import { Pool, type PoolClient } from 'pg';
import { config } from '@/config/env.js';

export const pool = new Pool({
  connectionString: config.DATABASE_URL,
  max: 10,
})

// Evita derrubar o processo por um erro em uma conexão ociosa.
pool.on('error', (err) => {
  console.error('Erro inesperado em uma conexão do banco:', err)
});

export type Tx = PoolClient

// Aceita tanto o pool (consulta avulsa) quanto uma transação em andamento.
export type Db = Pool | PoolClient;

// Executa várias operações como uma única transação:
// se qualquer uma falhar, nada é gravado.
export async function withTx<T>(fn: (client: Tx) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')

    return result
  } catch (err) {
    await client.query('ROLLBACK')
    throw err

  } finally {
    client.release()
  }
}
