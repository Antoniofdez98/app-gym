#!/usr/bin/env bash
# Instala Maestro, que maneja los móviles simulados, y comprueba que es la descarga de siempre.
set -euo pipefail
version=2.14.0
sum=8ec4d45b57d8fe1cabac5063fba93fe8badd1b0768a01918be2c192b28b96500
curl -fsSL --retry 3 -o "$RUNNER_TEMP/maestro.zip" "https://github.com/mobile-dev-inc/maestro/releases/download/cli-$version/maestro.zip"
echo "$sum  $RUNNER_TEMP/maestro.zip" | shasum -a 256 -c
unzip -q "$RUNNER_TEMP/maestro.zip" -d "$RUNNER_TEMP"
echo "$RUNNER_TEMP/maestro/bin" >> "$GITHUB_PATH"
