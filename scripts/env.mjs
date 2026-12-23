import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** Los mismos archivos y el mismo orden que Expo. Lo que ya está definido manda. */
export function loadEnv(root) {
  for (const file of ['.env.production.local', '.env.local', '.env.production', '.env']) {
    if (existsSync(join(root, file))) process.loadEnvFile(join(root, file));
  }
}
