const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', '.expo/*'] },
  {
    // Architekturregel: Nur src/lib/api/ spricht mit dem Backend, damit wir es später austauschen können.
    // Der klickbare Prototyp läuft ganz ohne, seine Daten kommen aus src/demo/.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/lib/api/**', 'src/lib/history.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@supabase/*'], message: 'Backend-Zugriff nur über Funktionen aus @/lib/api.' },
            { group: ['@/lib/api', '@/lib/api/*'], message: 'Der Prototyp spricht nicht mit der Datenbank. Beispieldaten kommen aus @/demo.' },
          ],
        },
      ],
    },
  },
]);
