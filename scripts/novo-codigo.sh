#!/usr/bin/env bash
# Apaga a sessão do WhatsApp e gera um código de pareamento novo. Comando fixo:
#   cd /root/togi-bot && bash scripts/novo-codigo.sh
cd "$(dirname "$0")/.."
LOG=/var/log/togi-bot.log

OLD=$(grep -a -c -E "🔑 Código|RECUSOU" "$LOG" 2>/dev/null); OLD=${OLD:-0}
togictl stop togi-bot >/dev/null 2>&1
sed -i '/^PAIRING_MODE=/d' .env 2>/dev/null   # garante o modo código (não QR)
rm -rf data/auth data/auth-antiga-*
togictl start togi-bot >/dev/null 2>&1

echo "⏳ Gerando código novo (até 90 s)..."
NEW=$OLD
for _ in $(seq 1 45); do
  NEW=$(grep -a -c -E "🔑 Código|RECUSOU" "$LOG" 2>/dev/null); NEW=${NEW:-0}
  [ "$NEW" -gt "$OLD" ] && break
  sleep 2
done

echo "===COPIE DAQUI==="
grep -E '^PAIRING_PHONE=' .env 2>/dev/null | sed 's/=.*\(....\)$/=…\1/'
if [ "$NEW" -gt "$OLD" ]; then
  grep -a -E "🔑 Código|🕒 Gerado|RECUSOU|📄 O WhatsApp|💥 Resposta" "$LOG" | tail -3
else
  echo "⚠️ Nenhum código ainda. Últimas linhas do log:"
  tail -n 15 "$LOG" 2>/dev/null
fi
echo "===ATÉ AQUI==="
echo "📱 No celular do bot: Aparelhos conectados → Conectar aparelho → Conectar com número de telefone"
