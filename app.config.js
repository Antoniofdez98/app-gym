// Añade a `app.json` lo que no está en el repositorio. EAS deja en esta variable la ruta del
// `google-services.json` de Firebase; sin ella, la app de Android funciona pero no recibe avisos.
module.exports = ({ config }) => {
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  return googleServicesFile ? { ...config, android: { ...config.android, googleServicesFile } } : config;
};
