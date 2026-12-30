import { readFile } from 'node:fs/promises';
import { Client } from 'pg';
import { runMigrations } from '../src/db/migrate.js';

// Roda UMA vez antes de todos os testes: zera o banco de testes, aplica as migrações
// e cadastra os tipos de moeda. Nunca toca no banco de desenvolvimento.
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error('Defina TEST_DATABASE_URL (apontando para o banco game_test).');
  }
  if (!new URL(url).pathname.includes('test')) {
    throw new Error('O banco de testes precisa ter "test" no nome (por segurança).');
  }

  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('DROP SCHEMA public CASCADE');
    await client.query('CREATE SCHEMA public');
  } finally {
    await client.end();
  }

  await runMigrations(url);

  const raw = await readFile(new URL('../rules/currencies.json', import.meta.url), 'utf8');
  const { currencies } = JSON.parse(raw) as { currencies: { id: string; name: string }[] };

  const seed = new Client({ connectionString: url });
  await seed.connect();
  try {
    for (const currency of currencies) {
      await seed.query('INSERT INTO currency_types (id, name) VALUES ($1, $2)', [
        currency.id,
        currency.name,
      ]);
    }
  } finally {
    await seed.end();
  }
}
