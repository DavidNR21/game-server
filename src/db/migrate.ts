import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';

const DEFAULT_DIR = fileURLToPath(new URL('../../migrations/', import.meta.url));

// Número fixo do "cadeado" do banco: impede duas execuções de migração ao mesmo tempo.
const LOCK_ID = 727_274;

// Aplica, em ordem, os arquivos migrations/NNN_nome.sql que ainda não foram aplicados.
// Cada arquivo roda em uma transação: ou aplica inteiro, ou nada.
export async function runMigrations(
  connectionString: string,
  dir: string = DEFAULT_DIR,
): Promise<string[]> {
  const client = new Client({ connectionString });
  await client.connect();
  const applied: string[] = [];

  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name       text PRIMARY KEY,
        checksum   text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const { rows } = await client.query<{ name: string; checksum: string }>(
      'SELECT name, checksum FROM schema_migrations',
    );
    const done = new Map(rows.map((row) => [row.name, row.checksum]));

    const files = (await readdir(dir)).filter((file) => /^\d+_.+\.sql$/.test(file)).sort();

    for (const file of files) {
      const sql = await readFile(path.join(dir, file), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const previous = done.get(file);

      if (previous !== undefined) {
        if (previous !== checksum) {
          throw new Error(
            `A migração ${file} já foi aplicada e depois foi alterada. ` +
              'Crie uma nova migração em vez de editar a antiga.',
          );
        }
        continue;
      }

      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)', [
          file,
          checksum,
        ]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        const motivo = err instanceof Error ? err.message : String(err);
        throw new Error(`Falha na migração ${file}: ${motivo}`, { cause: err });
      }
      applied.push(file);
    }

    return applied;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]).catch(() => undefined);
    await client.end();
  }
}
