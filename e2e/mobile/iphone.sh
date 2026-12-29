#!/usr/bin/env bash
# Enciende un iPhone simulado, instala la app y hace los recorridos contra el servidor de la dirección dada.
set -euo pipefail
cd "$(dirname "$0")/../.."
server=$1
out=${2:-pantallas}
mkdir -p "$out"

node e2e/mobile/proxy.mjs 54321 "$server" &
trap 'kill %1' EXIT
curl -fsS --retry 20 --retry-delay 3 --retry-all-errors -o /dev/null http://localhost:54321/auth/v1/health -H "apikey: $EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY"

phone=$(xcrun simctl list devices available -j | node -e '
  const { devices } = JSON.parse(require("node:fs").readFileSync(0));
  const phones = Object.keys(devices).filter((os) => /iOS/.test(os)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .flatMap((os) => devices[os].filter((d) => d.name === "iPhone 17"));
  console.log(phones.at(-1).udid);')
xcrun simctl boot "$phone"
xcrun simctl bootstatus "$phone"
# Que no se ofrezca a guardar contraseñas. No siempre hace caso: `pasos/entrar.yaml` cierra la ventana si sale.
xcrun simctl spawn "$phone" defaults write com.apple.WebUI AutoFillPasswords -bool NO
xcrun simctl install "$phone" ios/build/Build/Products/Release-iphonesimulator/Barzen.app

result=0
maestro --device "$phone" test --no-ansi -e PROXY=http://localhost:54321 --format junit --output "$out/informe.xml" --test-output-dir "$out" e2e/mobile || result=$?
cp ~/Library/Logs/DiagnosticReports/Barzen*.ips "$out/" 2>/dev/null && echo '::warning::La app se ha cerrado: mira el archivo .ips' || true
exit $result
