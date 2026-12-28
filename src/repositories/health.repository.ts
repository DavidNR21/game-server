import { pool } from '@/db/pool.js';

// Camada de banco: aqui só existe SQL, nenhuma regra de negócio.
export async function getDatabaseTime(): Promise<Date> {
  const { rows } = await pool.query<{ now: Date }>('SELECT now() AS now');
  const row = rows[0];
  if (!row) {
    throw new Error('O banco não devolveu a hora.');
  }
  return row.now;
}
