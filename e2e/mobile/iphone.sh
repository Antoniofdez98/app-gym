#!/usr/bin/env bash
# Enciende un iPhone simulado, instala la app y hace los recorridos contra el servidor de la dirección dada.
set -euo pipefail
cd "$(dirname "$0")/../.."
server=$1
out=${2:-pantallas}
mkdir -p "$out"

node e2e/mobile/proxy.mjs 54321 "$server" &
trap 'kill %1' EXIT
if ! curl -fsS --retry 20 --retry-delay 3 --retry-all-errors -o /dev/null http://localhost:54321/auth/v1/health -H "apikey: $EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY"; then
  # ¿No existe la dirección provisional, o es este ordenador el que no la encuentra? Lo dicen los servidores de
  # nombres: el de aquí y uno de los de Cloudflare, que es quien la da.
  name=${server#https://}
  echo "::error::El servidor de prueba no contesta en $server"
  echo "Aquí: $(dig +short "$name" | tr '\n' ' ')"
  echo "En Cloudflare: $(dig +short "@$(dig +short NS trycloudflare.com | head -1)" "$name" | tr '\n' ' ')"
  exit 1
fi

phone=$(xcrun simctl list devices available -j | node -e '
  const { devices } = JSON.parse(require("node:fs").readFileSync(0));
  const phones = Object.keys(devices).filter((os) => /iOS/.test(os)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .flatMap((os) => devices[os].filter((d) => d.name === "iPhone 17"));
  console.log(phones.at(-1).udid);')
# Que no se ofrezca a guardar contraseñas: su ventana tapa la app. Se dice antes de encenderlo, que es cuando lo
# lee, y otra vez después, por si al estrenarlo se borra.
prefs=~/Library/Developer/CoreSimulator/Devices/$phone/data/Library/Preferences
mkdir -p "$prefs"
defaults write "$prefs/com.apple.WebUI" AutoFillPasswords -bool NO
xcrun simctl boot "$phone"
xcrun simctl bootstatus "$phone" > /dev/null
xcrun simctl spawn "$phone" defaults write com.apple.WebUI AutoFillPasswords -bool NO
xcrun simctl install "$phone" ios/build/Build/Products/Release-iphonesimulator/Barzen.app

# Recién encendido va muy lento.
export MAESTRO_DRIVER_STARTUP_TIMEOUT=600000
result=0
maestro --device "$phone" test --no-ansi -e PROXY=http://localhost:54321 --format junit --output "$out/informe.xml" --test-output-dir "$out" e2e/mobile || result=$?
node e2e/mobile/que-se-veia.mjs "$out"
node e2e/mobile/tiempos.mjs "$out" || true
node e2e/mobile/barra-de-estado.mjs "$out" iphone || result=1
cp ~/Library/Logs/DiagnosticReports/Barzen*.ips "$out/" 2>/dev/null && echo '::warning::La app se ha cerrado: mira el archivo .ips' || true
exit $result
