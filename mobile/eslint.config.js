const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', '.expo/*'] },
  {
    // Architekturregel: Nur src/lib/api/ spricht mit dem Backend, damit wir es später austauschen können.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/lib/api/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@supabase/*'], message: 'Backend-Zugriff nur über Funktionen aus @/lib/api.' },
            { group: ['@/lib/api/*'], message: 'Nur über @/lib/api importieren, nicht aus einzelnen Dateien darin.' },
          ],
        },
      ],
    },
  },
]);
