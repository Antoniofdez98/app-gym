// Añade a `app.json` lo que depende de dónde se compila:
//   * De qué commit sale la app, para que el panel de la plataforma diga qué hay publicado.
//   * El `google-services.json` de Firebase, que no está en el repositorio: EAS deja su ruta en
//     GOOGLE_SERVICES_JSON. Sin él, la app de Android funciona pero no recibe avisos.
const { execSync } = require('node:child_process');

function commit() {
  if (process.env.EAS_BUILD_GIT_COMMIT_HASH) return process.env.EAS_BUILD_GIT_COMMIT_HASH.slice(0, 7);
  try {
    return execSync('git rev-parse --short=7 HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return undefined; // sin git, el panel enseña solo la versión
  }
}

module.exports = ({ config }) => {
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  return {
    ...config,
    ...(googleServicesFile && { android: { ...config.android, googleServicesFile } }),
    extra: { ...config.extra, commit: commit() },
  };
};
