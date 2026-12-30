import { config } from '@/config/env.js';
import { pool } from '@/db/pool.js';

// Apaga TUDO do banco de desenvolvimento. Só roda com NODE_ENV=development.
if (config.NODE_ENV !== 'development') {
  console.error('db:reset só pode rodar com NODE_ENV=development.');
  process.exit(1);
}

await pool.query('DROP SCHEMA public CASCADE');
await pool.query('CREATE SCHEMA public');
await pool.end();

console.log('Banco de desenvolvimento zerado.');
