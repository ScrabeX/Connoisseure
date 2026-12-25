// Erzeugt database.ts aus einer frischen lokalen Datenbank mit allen Migrationen, also schon bevor etwas live geht.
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
const types = await generateTypescript(sortGeneratorMetadata(metadata), {
  detectOneToOneRelationships: true,
  postgrestVersion: '17.1', // Version der Schnittstelle live
});
await pool.end();
execFileSync('dropdb', [database]);
writeFileSync(new URL('database.ts', import.meta.url), header + types);
