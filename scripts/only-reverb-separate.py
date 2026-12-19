#!/usr/bin/env python3
"""Separa só a voz para o Only Reverb e o .edit.

Motor padrão: MDX-Net "Kim Vocal 2" (ONNX, ~67 MB). Usa poucas centenas de
MB de memória; o Demucs que era usado antes passava de 4 GB e o servidor
matava o processo (SIGKILL). O Demucs continua disponível com
TOGI_VOCAL_ENGINE=demucs no .env, para servidores com mais memória.

A música é lida e gravada em blocos de 60 s (com 2 s de mistura entre um
bloco e outro), então a memória não cresce com o tamanho da música.
"""

import os
import sys
import urllib.request
from pathlib import Path

THREADS = os.environ.get("TOGI_AUDIO_THREADS", "1")
for name in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "NUMEXPR_NUM_THREADS"):
    os.environ[name] = THREADS
os.environ.setdefault("HF_HUB_VERBOSITY", "error")
os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
os.environ.setdefault("TQDM_DISABLE", "1")

import warnings  # noqa: E402

warnings.filterwarnings("ignore")

import numpy as np  # noqa: E402
import onnxruntime as ort  # noqa: E402
import soundfile as sf  # noqa: E402

SAMPLE_RATE = 44100
BLOCK = 60 * SAMPLE_RATE
OVERLAP = 2 * SAMPLE_RATE
ENGINE = os.environ.get("TOGI_VOCAL_ENGINE", "mdx").strip().lower()


def session_options() -> ort.SessionOptions:
    threads = int(THREADS) if THREADS.isdigit() else 1
    options = ort.SessionOptions()
    options.intra_op_num_threads = threads
    options.inter_op_num_threads = 1
    options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
    options.enable_cpu_mem_arena = False
    options.enable_mem_pattern = False
    # ENABLE_ALL: ~30% mais rápido que o BASIC, quase sem memória a mais
    options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    options.add_session_config_entry("session.intra_op.allow_spinning", "0")
    options.add_session_config_entry("session.inter_op.allow_spinning", "0")
    return options


# ───────────── MDX-Net (Kim Vocal 2) ─────────────
MDX_URL = os.environ.get(
    "TOGI_MDX_URL",
    "https://github.com/TRvlvr/model_repo/releases/download/all_public_uvr_models/Kim_Vocal_2.onnx",
)
MDX_PATH = Path(os.environ.get("TOGI_MDX_MODEL", "data/models/Kim_Vocal_2.onnx"))
N_FFT = 7680
HOP = 1024
DIM_F = 3072
DIM_T = 256
CHUNK = HOP * (DIM_T - 1)
TRIM = N_FFT // 2
GEN = CHUNK - 2 * TRIM
COMPENSATE = 1.009
WINDOW = (0.5 - 0.5 * np.cos(2 * np.pi * np.arange(N_FFT) / N_FFT)).astype(np.float32)  # hann periódica


def ensure_mdx_model() -> Path:
    if MDX_PATH.is_file() and MDX_PATH.stat().st_size > 50_000_000:
        return MDX_PATH
    MDX_PATH.parent.mkdir(parents=True, exist_ok=True)
    print("Baixando o modelo de voz (uma vez só, ~67 MB)...", flush=True)
    temp = MDX_PATH.with_suffix(".part")
    urllib.request.urlretrieve(MDX_URL, temp)
    if temp.stat().st_size < 50_000_000:
        temp.unlink(missing_ok=True)
        raise RuntimeError("Download do modelo de voz incompleto.")
    temp.replace(MDX_PATH)
    return MDX_PATH


def stft(wave: np.ndarray) -> np.ndarray:
    """(2, CHUNK) -> (4, DIM_F, DIM_T) [L real, L imag, R real, R imag], igual ao torch.stft(center=True)."""
    padded = np.pad(wave, ((0, 0), (TRIM, TRIM)), mode="reflect")
    starts = np.arange(DIM_T) * HOP
    frames = np.stack([padded[:, s:s + N_FFT] for s in starts], axis=1) * WINDOW  # (2, T, N_FFT)
    spec = np.fft.rfft(frames, axis=-1)[:, :, :DIM_F].transpose(0, 2, 1)  # (2, F, T)
    return np.stack([spec.real, spec.imag], axis=1).reshape(4, DIM_F, DIM_T).astype(np.float32)


def istft(spec: np.ndarray) -> np.ndarray:
    """(4, DIM_F, DIM_T) -> (2, CHUNK), igual ao torch.istft(center=True)."""
    spec = spec.reshape(2, 2, DIM_F, DIM_T)
    full = np.zeros((2, N_FFT // 2 + 1, DIM_T), dtype=np.complex64)
    full[:, :DIM_F] = spec[:, 0] + 1j * spec[:, 1]
    frames = np.fft.irfft(full.transpose(0, 2, 1), n=N_FFT, axis=-1) * WINDOW  # (2, T, N_FFT)
    length = N_FFT + HOP * (DIM_T - 1)
    out = np.zeros((2, length), dtype=np.float32)
    env = np.zeros(length, dtype=np.float32)
    for t in range(DIM_T):
        s = t * HOP
        out[:, s:s + N_FFT] += frames[:, t]
        env[s:s + N_FFT] += WINDOW ** 2
    out /= np.maximum(env, 1e-11)
    return out[:, TRIM:TRIM + CHUNK]


class MdxSeparator:
    def __init__(self, denoise: bool):
        self.session = ort.InferenceSession(str(ensure_mdx_model()), sess_options=session_options(),
                                            providers=["CPUExecutionProvider"])
        self.input = self.session.get_inputs()[0].name
        self.denoise = denoise

    def run(self, spec: np.ndarray) -> np.ndarray:
        out = self.session.run(None, {self.input: spec[np.newaxis]})[0][0]
        if self.denoise:  # modo ultra: média com a versão invertida (tira chiado)
            out = (out - self.session.run(None, {self.input: -spec[np.newaxis]})[0][0]) * 0.5
        return out

    def __call__(self, mix: np.ndarray) -> np.ndarray:
        n = mix.shape[1]
        pad = GEN - n % GEN
        padded = np.concatenate([np.zeros((2, TRIM), np.float32), mix,
                                 np.zeros((2, pad + TRIM), np.float32)], axis=1)
        parts = []
        for i in range(0, n + pad, GEN):
            spec = stft(padded[:, i:i + CHUNK])
            parts.append(istft(self.run(spec))[:, TRIM:-TRIM])
        return (np.concatenate(parts, axis=1)[:, :n] * COMPENSATE).astype(np.float32)


# ───────────── Demucs (antigo, precisa de mais de 4 GB) ─────────────
class DemucsSeparator:
    def __init__(self, precision: str):
        import demucs_onnx.inference as demucs_inference
        from demucs_onnx._hub import download_stem_model
        from demucs_onnx.providers import resolve_providers

        demucs_inference._make_session = lambda path, providers: ort.InferenceSession(
            str(path), sess_options=session_options(), providers=list(providers))
        self.inference = demucs_inference
        self.session = demucs_inference.session_pool().get(
            download_stem_model("vocals", precision=precision), resolve_providers("cpu"))

    def __call__(self, mix: np.ndarray) -> np.ndarray:
        return self.inference._chunked_separate_specialists(
            {"vocals": self.session}, np.ascontiguousarray(mix), verbose=False, progress=False,
        )["vocals"]


# ───────────── leitura/gravação em blocos ─────────────
def to_stereo(block: np.ndarray) -> np.ndarray:
    block = block.T
    if block.shape[0] == 1:
        return np.tile(block, (2, 1))
    return block[:2]


def separate_in_blocks(separator, source: Path, target: Path) -> None:
    with sf.SoundFile(str(source)) as reader, \
            sf.SoundFile(str(target), "w", samplerate=SAMPLE_RATE, channels=2, subtype="PCM_16") as writer:
        total = reader.frames
        pos = 0
        tail = None
        while pos < total:
            end = min(pos + BLOCK + OVERLAP, total)
            reader.seek(pos)
            mix = np.ascontiguousarray(to_stereo(reader.read(end - pos, dtype="float32", always_2d=True)))
            vocals = separator(mix)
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
        print("Uso: only-reverb-separate.py <normal|ultra> <entrada.wav 44.1kHz> <pasta-saida>", file=sys.stderr)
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
    if sf.info(str(source)).samplerate != SAMPLE_RATE:
        print("O áudio precisa estar em 44.1 kHz.", file=sys.stderr)
        return 2

    output_dir.mkdir(parents=True, exist_ok=True)
    vocal_path = output_dir / "vocals.wav"
    if ENGINE == "demucs":
        separator = DemucsSeparator("fp16weights" if mode == "normal" else "fp32")
    else:
        separator = MdxSeparator(denoise=(mode == "ultra"))
    print(f"Separando a voz: motor={ENGINE}, modo={mode}, threads={THREADS}, blocos de 60s", flush=True)

    separate_in_blocks(separator, source, vocal_path)

    if not vocal_path.is_file() or vocal_path.stat().st_size == 0:
        print("O modelo não produziu a faixa vocal esperada.", file=sys.stderr)
        return 1
    print("Faixa vocal isolada com sucesso.", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
