#!/usr/bin/env bash
# Con un Android simulado ya encendido y el servidor local en marcha: instala la app y hace los recorridos.
set -euo pipefail
cd "$(dirname "$0")/../.."
out=${1:-pantallas}
mkdir -p "$out"

node e2e/mobile/proxy.mjs 54331 http://127.0.0.1:54321 &
trap 'kill %1' EXIT
# «localhost» en el móvil es este ordenador.
adb reverse tcp:54321 tcp:54331
# Recién encendido va lento, y el aviso de que otra app no responde taparía la nuestra.
adb shell settings put global hide_error_dialogs 1
adb install -r android/app/build/outputs/apk/release/app-release.apk

result=0
maestro test --no-ansi -e PROXY=http://localhost:54331 --format junit --output "$out/informe.xml" --test-output-dir "$out" e2e/mobile || result=$?
node e2e/mobile/que-se-veia.mjs "$out"
node e2e/mobile/tiempos.mjs "$out" || true
node e2e/mobile/barra-de-estado.mjs "$out" android || result=1
# Maestro guarda el registro del móvil de cada recorrido: si la app se ha cerrado, ahí está el porqué.
grep -hE -A 12 'FATAL EXCEPTION|ReactNativeJS: .*(Error|Exception)' "$out"/*/*/logs/device-logcat.txt > "$out/cierres.txt" || true
if [ -s "$out/cierres.txt" ]; then echo '::group::Errores de la app en el móvil'; head -60 "$out/cierres.txt"; echo '::endgroup::'; fi
exit $result
