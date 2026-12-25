// Uses standard libpq environment variables. Never pass credentials as arguments.
import { readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function compareHistory(files, recorded) {
  const versions = files.filter(f => f.endsWith('.sql')).sort().map(file => {
    const match = /^(\d+)_.+\.sql$/.exec(file);
    if (!match) throw new Error('Invalid migration filename ' + file);
    return match[1];
  });
  if (!versions.length || new Set(versions).size !== versions.length)
    throw new Error('Empty migration directory or duplicate migration version');
  const seen = new Set(recorded);
  return {
    unrecorded: versions.filter(v => !seen.has(v)),
    remoteOnly: recorded.filter(v => !versions.includes(v)),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.PGHOST || !process.env.PGDATABASE)
    throw new Error('Set PGHOST and PGDATABASE for the intended database');
  const sql = 'select version from supabase_migrations.schema_migrations order by version';
  const rows = execFileSync('psql', ['-XAtw', '-v', 'ON_ERROR_STOP=1', '-c', sql], {
    encoding: 'utf8',
    env: { ...process.env, PGOPTIONS: '-c default_transaction_read_only=on -c statement_timeout=10000' },
  });
  const report = compareHistory(readdirSync(new URL('./migrations/', import.meta.url)), rows.split(/\r?\n/).filter(Boolean));
  console.log(report);
  if (report.unrecorded.length || report.remoteOnly.length) {
    console.error('History differs. Compare schema before repair. Unrecorded does not imply unapplied.');
    process.exitCode = 1;
  }
}
