const js = require('@eslint/js');
const globals = require('globals');

// SCRUM-69: lint step of the CI (SCRUM-26). The recommended rules only:
// they catch mistakes such as unused or undefined variables, not style.
module.exports = [
  { ignores: ['coverage/', 'uploads/', 'data/'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { ...globals.node },
    },
  },
  {
    files: ['tests/**/*.js'],
    languageOptions: { globals: { ...globals.jest } },
  },
];
