#!/usr/bin/env bash
# Con un iPhone simulado encendido o encendiéndose, instala la app y hace los recorridos contra el servidor de la dirección dada.
set -euo pipefail
cd "$(dirname "$0")/../.."
server=$1
out=${2:-pantallas}
mkdir -p "$out"

node e2e/mobile/proxy.mjs 54321 "$server" &
trap 'kill %1' EXIT
curl -fsS --retry 20 --retry-delay 3 --retry-all-errors -o /dev/null http://localhost:54321/auth/v1/health -H "apikey: $EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY"

phone=$(e2e/mobile/encender-iphone.sh)
xcrun simctl bootstatus "$phone" > /dev/null
# Que no se ofrezca a guardar contraseñas. No siempre hace caso: `pasos/entrar.yaml` cierra la ventana si sale.
xcrun simctl spawn "$phone" defaults write com.apple.WebUI AutoFillPasswords -bool NO
xcrun simctl install "$phone" ios/build/Build/Products/Release-iphonesimulator/Barzen.app

result=0
maestro --device "$phone" test --no-ansi -e PROXY=http://localhost:54321 --format junit --output "$out/informe.xml" --test-output-dir "$out" e2e/mobile || result=$?
cp ~/Library/Logs/DiagnosticReports/Barzen*.ips "$out/" 2>/dev/null && echo '::warning::La app se ha cerrado: mira el archivo .ips' || true
exit $result
