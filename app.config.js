// Añade a `app.json` de qué commit sale la app, para que el panel de la plataforma diga qué hay publicado.
const { execSync } = require('node:child_process');

function commit() {
  if (process.env.EAS_BUILD_GIT_COMMIT_HASH) return process.env.EAS_BUILD_GIT_COMMIT_HASH.slice(0, 7);
  try {
    return execSync('git rev-parse --short=7 HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return undefined; // sin git, el panel enseña solo la versión
  }
}

module.exports = ({ config }) => ({ ...config, extra: { ...config.extra, commit: commit() } });
