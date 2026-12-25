// Erzeugt aus einer frischen lokalen Datenbank mit allen Migrationen, also schon bevor etwas live geht:
//   database.ts    Typen aller Tabellen und Funktionen für die App
//   errors.ts      Schlüssel und deutscher Satz jedes Fehlers, den das Backend selbst meldet
//   events.ts      jedes Ereignis im Postfach mit seinem Schalter, Symbol und Ziel in der App
//   functions.sql  Quelltext aller Funktionen, so wie sie nach der letzten Migration sind. Ein Pull Request zeigt damit,
//                  was sich an einer Funktion wirklich ändert, auch wenn die Migration sie ganz neu schreibt.
// Nach jeder neuen Migration: npm ci --prefix app/supabase/types && node app/supabase/types/generate.mjs
// Braucht dasselbe Postgres wie tests/run.sh, und PGHOST muss gesetzt sein.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generateTypescript, sortGeneratorMetadata } from '@supabase/postgrest-typegen/generation';
import { introspect } from '@supabase/postgrest-typegen/introspection';
import pg from 'pg';

const header = `// Automatisch erzeugt aus den Migrationen, nicht von Hand ändern.
// Neu erzeugen nach jeder Migration: siehe ./generate.mjs. GitHub prüft, ob diese Datei dazu passt.
// Erlaubte Werte der Textspalten (status, role, ...) stehen in ./values.ts.
`;

const database = 'connoisseure_types';
execFileSync(fileURLToPath(new URL('../tests/fresh_db.sh', import.meta.url)), [database], { stdio: 'inherit' });
const pool = new pg.Pool({ database });
const metadata = await introspect(pool, { includedSchemas: ['public'] });
const { rows: functions } = await pool.query(`
  select oid::regprocedure::text as name, prosrc as body, pg_get_functiondef(oid) as source
    from pg_proc
   where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
     and proname <> 'rls_auto_enable' -- legt Supabase selbst an
   order by pronamespace::regnamespace::text collate "C", oid::regprocedure::text collate "C"`);
const { rows: events } = await pool.query('select event, topic, emoji, target from private.events order by event collate "C"');
const types = await generateTypescript(sortGeneratorMetadata(metadata), {
  detectOneToOneRelationships: true,
  postgrestVersion: '17.1', // Version der Schnittstelle live
});
await pool.end();
execFileSync('dropdb', [database]);

// Jeder Fehler ist ein Aufruf private.fail('schlüssel', 'Satz', ...). Beides muss wörtlich dastehen, und ein Schlüssel hat
// überall denselben Satz, sonst fehlt hier etwas, das die App übersetzen soll.
const errors = {};
for (const { name, body } of functions) {
  const calls = [...body.matchAll(/private\.fail\(\s*'(\w+)',\s*'((?:[^']|'')+)'/g)];
  if (calls.length !== body.split('private.fail(').length - 1) throw new Error(`${name}: private.fail ohne festen Schlüssel oder Satz`);
  for (const [, key, quoted] of calls) {
    const text = quoted.replaceAll("''", "'");
    if ((errors[key] ??= text) !== text) throw new Error(`${name}: ${key} hat zwei Sätze: „${errors[key]}“ und „${text}“`);
  }
}

writeFileSync(new URL('database.ts', import.meta.url), header + types);
writeFileSync(
  new URL('errors.ts', import.meta.url),
  `// Automatisch erzeugt aus den Migrationen, nicht von Hand ändern. Siehe ./generate.mjs.
// Alle Fehler, die das Backend selbst meldet. supabase-js liefert den Schlüssel in error.hint, den fertigen deutschen Satz
// in error.message und die Werte für {max} und Co. als JSON-Text in error.details. Fehler ohne einen dieser Schlüssel
// kommen von woanders (kein Netz, abgemeldet, Eingabe zu lang), dafür braucht die App einen allgemeinen Satz.
export const errors = {
${Object.keys(errors).sort().map((key) => `  ${key}: ${JSON.stringify(errors[key])},\n`).join('')}} as const

export type ErrorKey = keyof typeof errors
`,
);
writeFileSync(
  new URL('events.ts', import.meta.url),
  `// Automatisch erzeugt aus private.events, nicht von Hand ändern. Siehe ./generate.mjs.
// topic: der Schalter in den Einstellungen (null: hat keinen eigenen). target: welcher Screen beim Antippen aufgeht. Dasselbe target
// steht in notifications.data, dazu die passenden ids. Ältere Apps kennen neue Werte nicht und öffnen dann das Postfach.
export const events = {
${events.map(({ event, ...rest }) => `  ${event}: ${JSON.stringify(rest)},\n`).join('')}} as const

export type NotificationEvent = keyof typeof events
export type NotificationTopic = NonNullable<(typeof events)[NotificationEvent]["topic"]>
export type NotificationTarget = (typeof events)[NotificationEvent]["target"]
`,
);
writeFileSync(
  new URL('functions.sql', import.meta.url),
  `-- Automatisch erzeugt aus den Migrationen, nicht von Hand ändern und nicht ausführen. Siehe ./generate.mjs.
-- Zum Nachlesen: So sehen die Funktionen heute aus. Ändern geht nur mit einer neuen Migration.
${functions.map((f) => `\n${f.source.trimEnd()};\n`).join('')}`,
);
