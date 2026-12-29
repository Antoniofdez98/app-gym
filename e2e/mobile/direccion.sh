#!/usr/bin/env bash
# Da al servidor de prueba una dirección provisional de Cloudflare y la escribe en direccion.txt cuando ya funciona.
#
# Cloudflare dice la dirección al momento, pero a veces tarda muchos minutos en publicarla
# (https://github.com/cloudflare/cloudflared/issues/1835). Por eso se comprueba antes de darla y, si tarda, se
# pide otra sin soltar las anteriores: vale la primera que conteste.
set -euo pipefail
cloudflared=${1:-./cloudflared}
every=${2:-480} # segundos hasta pedir otra
most=4
asked=0
start=$SECONDS

while [ $((SECONDS - start)) -lt $((every * (most + 1))) ]; do
  if [ $asked -lt $most ] && [ $((SECONDS - start)) -ge $((every * asked)) ]; then
    asked=$((asked + 1))
    nohup "$cloudflared" tunnel --no-autoupdate --url http://127.0.0.1:54321 > "tunnel-$asked.log" 2>&1 &
  fi
  # Se pregunta a los servidores de nombres de Cloudflare: los demás recuerdan un rato que no existía.
  names=$(dig +short NS trycloudflare.com | head -1 || true)
  for log in tunnel-*.log; do
    address=$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$log" | grep -v '//api\.' | head -1 || true)
    [ -n "$address" ] && [ -n "$names" ] || continue
    host=${address#https://}
    ip=$(dig +short +time=3 +tries=1 A "$host" "@$names" | grep -E '^[0-9.]+$' | head -1 || true)
    [ -n "$ip" ] || continue
    if curl -fsS -m 10 -o /dev/null --resolve "$host:443:$ip" "$address/auth/v1/health" -H "apikey: $EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY"; then
      echo "$address" > direccion.txt
      echo "Funciona a los $((SECONDS - start)) s, con $asked pedidas."
      exit 0
    fi
  done
  sleep 5
done
echo '::error::Cloudflare no ha publicado ninguna dirección provisional'
exit 1
