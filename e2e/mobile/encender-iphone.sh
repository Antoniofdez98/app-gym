#!/usr/bin/env bash
# Enciende un iPhone simulado, si no lo está ya, y dice cuál es. No espera: tarda varios minutos.
set -euo pipefail
phone=$(xcrun simctl list devices available -j | node -e '
  const { devices } = JSON.parse(require("node:fs").readFileSync(0));
  const phones = Object.keys(devices).filter((os) => /iOS/.test(os)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .flatMap((os) => devices[os].filter((d) => d.name === "iPhone 17"));
  console.log((phones.find((d) => d.state !== "Shutdown") ?? phones.at(-1)).udid);')
xcrun simctl boot "$phone" 2> /dev/null || true
echo "$phone"
