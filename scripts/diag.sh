#!/usr/bin/env bash
# Diagnóstico do Togi Bot. Comando fixo:
#   cd /root/togi-bot && bash scripts/diag.sh
# Não mostra chaves nem valores do .env.
cd "$(dirname "$0")/.."
LOG=/var/log/togi-bot.log

echo "===COPIE DAQUI==="
echo "== VERSÃO =="
git log -1 --format='%h %ci — %s' 2>/dev/null
echo "Node $(node -v 2>/dev/null) · Baileys $(node -p "require('./node_modules/@whiskeysockets/baileys/package.json').version" 2>/dev/null)"

echo "== BOT =="
togictl status togi-bot 2>&1
echo "Processos do bot: $(pgrep -f 'node src/bootstrap.js' 2>/dev/null | wc -l)"

echo "== SESSÃO DO WHATSAPP =="
node -e "
try {
  const c = require('./data/auth/creds.json');
  console.log('Pareado:', c.registered ? 'SIM' : 'NÃO');
  console.log('Número na sessão:', c.me?.id ? '…' + String(c.me.id).split(/[:@]/)[0].slice(-4) : 'nenhum');
  console.log('Plataforma do celular:', c.platform || 'desconhecida');
} catch { console.log('Sem sessão (data/auth/creds.json não existe)'); }" 2>/dev/null
echo "PAIRING_PHONE no .env: $(grep -q '^PAIRING_PHONE=.' .env 2>/dev/null && echo "…$(grep '^PAIRING_PHONE=' .env | tr -dc '0-9' | tail -c 4)" || echo 'NÃO')"

echo "== MEMÓRIA =="
LIM=$(cat /sys/fs/cgroup/memory.max 2>/dev/null || cat /sys/fs/cgroup/memory/memory.limit_in_bytes 2>/dev/null)
USE=$(cat /sys/fs/cgroup/memory.current 2>/dev/null || cat /sys/fs/cgroup/memory/memory.usage_in_bytes 2>/dev/null)
case "$LIM" in ''|max) LIMTXT="sem limite" ;; *) LIMTXT="$((LIM / 1048576)) MB" ;; esac
echo "Limite: $LIMTXT · Em uso: $((${USE:-0} / 1048576)) MB · $(grep oom_kill /sys/fs/cgroup/memory.events 2>/dev/null || echo 'oom_kill ?')"

echo "== EXTRAS =="
echo "yt-dlp: $(/usr/local/bin/yt-dlp --version 2>/dev/null || yt-dlp --version 2>/dev/null || echo 'não instalado')"
echo "IA de voz: $([ -x .venv-audio/bin/python ] && echo instalada || echo 'NÃO') · modelo: $([ -s data/models/Kim_Vocal_2.onnx ] && echo ok || echo 'NÃO')"
for k in GROQ_API_KEY GEMINI_API_KEY MISTRAL_API_KEY; do grep -q "^$k=." .env 2>/dev/null && echo "$k: SIM"; done

echo "== CONEXÃO (últimos eventos) =="
grep -a -E "Código:|conexão #|Motivo:|CONECTADO|PAREAMENTO|PAUSADO|FALHA|Tentativa [0-9]" "$LOG" 2>/dev/null | tail -n 18

echo "== ERROS RECENTES =="
grep -a -E "❌|💥|Error|ERRO" "$LOG" 2>/dev/null | grep -v -E "No session found|Bad MAC" | tail -n 8
echo "===ATÉ AQUI==="
