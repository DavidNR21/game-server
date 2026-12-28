import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from '@/app.js';
import { pool, withTx } from '@/db/pool.js';

afterAll(async () => {
  await pool.end();
});

describe('banco de dados', () => {
  it('os testes usam o banco game_test', async () => {
    const { rows } = await pool.query<{ db: string }>('SELECT current_database() AS db');
    expect(rows[0]?.db).toBe('game_test');
  });

  it('GET /health/db responde ok', async () => {
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/health/db' });

    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('ok');

    await app.close();
  });

  it('withTx desfaz tudo quando ocorre um erro', async () => {
    await pool.query('DROP TABLE IF EXISTS teste_tx');
    await pool.query('CREATE TABLE teste_tx (n int)');

    await expect(
      withTx(async (c) => {
        await c.query('INSERT INTO teste_tx (n) VALUES (1)');
        throw new Error('falha proposital');
      }),
    ).rejects.toThrow('falha proposital');

    const { rows } = await pool.query<{ total: number }>(
      'SELECT count(*)::int AS total FROM teste_tx',
    );
    expect(rows[0]?.total).toBe(0);

    await pool.query('DROP TABLE teste_tx');
  });
});