import { existsSync } from 'node:fs';

import { defineConfig, devices } from '@playwright/test';

// Algunos entornos ya traen un Chromium instalado.
const chromium = '/opt/pw-browsers/chromium';

export default defineConfig({
  testDir: 'e2e',
  workers: 1, // comparten los datos de demostración
  retries: 0,
  use: {
    baseURL: 'http://localhost:8081',
    locale: 'es-ES',
    trace: 'retain-on-failure',
    launchOptions: existsSync(chromium) ? { executablePath: chromium } : {},
  },
  projects: [{ name: 'móvil', use: { ...devices['Pixel 7'] } }],
  webServer: { command: 'node e2e/serve.mjs', url: 'http://localhost:8081', reuseExistingServer: true },
});
