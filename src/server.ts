import { buildApp } from '@/app.js';
import { config } from '@/config/env.js';
import { pool } from '@/db/pool.js';

const app = await buildApp();

async function shutdown(signal: string) {
  app.log.info(`Recebido ${signal}, encerrando...`);
  await app.close();
  await pool.end();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

try {
  // Falha cedo, com mensagem clara, se o banco estiver inacessível.
  await pool.query('SELECT 1');
  await app.listen({ port: config.PORT, host: '127.0.0.1' });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}