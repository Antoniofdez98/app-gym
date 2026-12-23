const expo = require('eslint-config-expo/flat');
const { defineConfig } = require('eslint/config');

module.exports = defineConfig([expo, { ignores: ['dist/*', 'dist-landing/*', 'src/lib/database.types.ts'] }]);
