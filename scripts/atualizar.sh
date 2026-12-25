#!/usr/bin/env bash
# Atualização do Togi Bot no servidor. Comando fixo (sempre o mesmo):
#
#   cd /root/togi-bot && git fetch origin && git checkout -B ccr-2df20dce-72xfhe origin/ccr-2df20dce-72xfhe && bash scripts/atualizar.sh
#
# Só instala o que estiver faltando ou tiver mudado, e reinicia o bot no fim.
set -uo pipefail
cd "$(dirname "$0")/.."

ok()   { echo "✅ $*"; }
info() { echo "🔧 $*"; }
warn() { echo "⚠️  $*"; }

echo "===COPIE DAQUI==="
echo "━━━━━━━━ TOGI BOT — ATUALIZAÇÃO ━━━━━━━━"
ok "Código na versão $(git log -1 --format='%h — %s' 2>/dev/null)"

# 1. Dependências do Node (só se o package.json mudou)
HASH_FILE=node_modules/.togi-package-hash
NEW_HASH=$(sha1sum package.json | cut -d' ' -f1)
if [ ! -d node_modules ] || [ "$(cat "$HASH_FILE" 2>/dev/null)" != "$NEW_HASH" ]; then
  info "Instalando dependências do Node..."
  if npm install --omit=dev --no-audit --no-fund; then
    echo "$NEW_HASH" > "$HASH_FILE"
    ok "Dependências do Node instaladas"
  else
    warn "npm install falhou (o bot vai tentar ligar mesmo assim)"
  fi
else
  ok "Dependências do Node já em dia"
fi

# 2. IA de voz (.onlyreverb / .edit): só se faltar
if [ ! -x .venv-audio/bin/python ] || [ ! -s data/models/Kim_Vocal_2.onnx ]; then
  info "Instalando a IA de voz..."
  bash scripts/setup-audio-ai.sh || warn "IA de voz não instalou (só o .onlyreverb e o .edit ficam sem funcionar)"
else
  ok "IA de voz já instalada"
fi

# 3. yt-dlp oficial (.play) — ele mesmo se atualiza a cada 12h depois
if [ ! -x /usr/local/bin/yt-dlp ]; then
  info "Instalando o yt-dlp..."
  curl -fL --retry 3 -o /usr/local/bin/yt-dlp https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux \
    && chmod +x /usr/local/bin/yt-dlp && ok "yt-dlp instalado" || warn "Não consegui baixar o yt-dlp"
else
  ok "yt-dlp $(/usr/local/bin/yt-dlp --version 2>/dev/null)"
fi
if [ -f .env ] && ! grep -q '^YTDLP_PATH=' .env; then
  echo "YTDLP_PATH=/usr/local/bin/yt-dlp" >> .env
fi

# 4. Reinicia e confere
info "Reiniciando o bot..."
togictl restart togi-bot >/dev/null 2>&1 || togictl start togi-bot >/dev/null 2>&1
sleep 8
STATUS=$(togictl status togi-bot 2>&1)
echo "$STATUS"
if echo "$STATUS" | grep -q RUNNING; then
  ok "Bot ligado!"
else
  warn "O bot não ficou ligado. Últimas linhas do log:"
  tail -n 30 /var/log/togi-bot.log 2>/dev/null
fi
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "===ATÉ AQUI==="
