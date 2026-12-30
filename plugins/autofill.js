const { AndroidConfig, withAndroidStyles } = require('expo/config-plugins');

/**
 * Android pinta un rectángulo amarillo encima de los campos que rellena solo, con esquinas
 * rectas que se salen del borde redondeado. Aquí se deja transparente.
 */
module.exports = (config) => withAndroidStyles(config, (mod) => {
  mod.modResults = AndroidConfig.Styles.assignStylesValue(mod.modResults, {
    add: true,
    parent: AndroidConfig.Styles.getAppThemeGroup(),
    name: 'android:autofilledHighlight',
    value: '@android:color/transparent',
    targetApi: '26',
  });
  return mod;
});
