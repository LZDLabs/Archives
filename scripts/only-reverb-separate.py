#!/usr/bin/env python3
"""Separa só a voz (Demucs ONNX) para o Only Reverb e o .edit.

A música é lida e gravada em blocos de 60 s (com 2 s de mistura entre um
bloco e outro), então a memória usada não cresce com o tamanho da música.
Antes a música inteira (e várias cópias dela) ficava na memória e o
servidor matava o processo (SIGKILL) em músicas longas.
"""

import os
import sys
from pathlib import Path

# Sem pools extras de threads em servidores pequenos.
THREADS = os.environ.get("TOGI_AUDIO_THREADS", "1")
for name in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "NUMEXPR_NUM_THREADS"):
    os.environ[name] = THREADS
# Esconde o aviso "unauthenticated requests to the HF Hub" e barras de progresso.
os.environ.setdefault("HF_HUB_VERBOSITY", "error")
os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
os.environ.setdefault("TQDM_DISABLE", "1")

import warnings  # noqa: E402

warnings.filterwarnings("ignore")

import numpy as np  # noqa: E402
import onnxruntime as ort  # noqa: E402
import soundfile as sf  # noqa: E402
import demucs_onnx.inference as demucs_inference  # noqa: E402
from demucs_onnx import separate_stem  # noqa: E402
from demucs_onnx._hub import download_stem_model  # noqa: E402
from demucs_onnx.providers import resolve_providers  # noqa: E402

try:
    from huggingface_hub.utils import logging as hf_logging  # noqa: E402

    hf_logging.set_verbosity_error()
except Exception:  # noqa: BLE001
    pass

SAMPLE_RATE = demucs_inference.SAMPLE_RATE
BLOCK = 60 * SAMPLE_RATE
OVERLAP = 2 * SAMPLE_RATE


def enable_low_memory_runtime() -> None:
    """Uma thread, execução sequencial e sem pools grandes de memória do ORT."""
    threads = int(THREADS) if THREADS.isdigit() else 1

    def make_session(onnx_path, providers):
        options = ort.SessionOptions()
        options.intra_op_num_threads = threads
        options.inter_op_num_threads = 1
        options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
        options.enable_cpu_mem_arena = False
        options.enable_mem_pattern = False
        options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
        options.add_session_config_entry("session.intra_op.allow_spinning", "0")
        options.add_session_config_entry("session.inter_op.allow_spinning", "0")
        return ort.InferenceSession(str(onnx_path), sess_options=options, providers=list(providers))

    demucs_inference._make_session = make_session


def to_stereo(block: np.ndarray) -> np.ndarray:
    block = block.T  # (canais, amostras)
    if block.shape[0] == 1:
        return np.tile(block, (2, 1))
    return block[:2]


def separate_in_blocks(source: Path, target: Path, precision: str) -> None:
    model_path = download_stem_model("vocals", precision=precision)
    session = demucs_inference.session_pool().get(model_path, resolve_providers("cpu"))

    with sf.SoundFile(str(source)) as reader, \
            sf.SoundFile(str(target), "w", samplerate=SAMPLE_RATE, channels=2, subtype="PCM_16") as writer:
        total = reader.frames
        pos = 0
        tail = None
        while pos < total:
            end = min(pos + BLOCK + OVERLAP, total)
            reader.seek(pos)
            mix = to_stereo(reader.read(end - pos, dtype="float32", always_2d=True))
            vocals = demucs_inference._chunked_separate_specialists(
                {"vocals": session}, np.ascontiguousarray(mix), verbose=False, progress=False,
            )["vocals"]
            del mix

            if tail is not None:
                k = min(tail.shape[1], vocals.shape[1])
                ramp = np.linspace(0.0, 1.0, k, dtype=np.float32)
                vocals[:, :k] = tail[:, :k] * (1.0 - ramp) + vocals[:, :k] * ramp

            if end < total:
                writer.write(np.clip(vocals[:, :-OVERLAP], -1.0, 1.0).T)
                tail = vocals[:, -OVERLAP:].copy()
                pos = end - OVERLAP
            else:
                writer.write(np.clip(vocals, -1.0, 1.0).T)
                break
            del vocals


def main() -> int:
    if len(sys.argv) != 4:
        print("Uso: only-reverb-separate.py <normal|ultra> <entrada> <pasta-saida>", file=sys.stderr)
        return 2

    mode = sys.argv[1].strip().lower()
    source = Path(sys.argv[2])
    output_dir = Path(sys.argv[3])

    if mode not in {"normal", "ultra"}:
        print("Modo inválido. Use normal ou ultra.", file=sys.stderr)
        return 2
    if not source.is_file():
        print("Arquivo de áudio de entrada não encontrado.", file=sys.stderr)
        return 2

    output_dir.mkdir(parents=True, exist_ok=True)
    precision = "fp16weights" if mode == "normal" else "fp32"
    vocal_path = output_dir / "vocals.wav"
    print(f"Separando a voz: modo={mode}, precisão={precision}, threads={THREADS}, blocos de 60s", flush=True)

    enable_low_memory_runtime()
    try:
        info = sf.info(str(source))
        blockwise = info.samplerate == SAMPLE_RATE
    except Exception:  # noqa: BLE001
        blockwise = False

    if blockwise:
        separate_in_blocks(source, vocal_path, precision)
    else:
        # Formato que o soundfile não lê em blocos: caminho antigo (música inteira).
        separate_stem(
            input=source, stem="vocals", output_dir=output_dir, providers="cpu",
            precision=precision, verbose=False, progress=False, output_format="wav",
        )

    if not vocal_path.is_file() or vocal_path.stat().st_size == 0:
        print("O modelo não produziu a faixa vocal esperada.", file=sys.stderr)
        return 1

    print("Faixa vocal isolada com sucesso.", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
