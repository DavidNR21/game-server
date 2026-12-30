import { config } from '@/config/env.js';
import { runMigrations } from '@/db/migrate.js';

const applied = await runMigrations(config.DATABASE_URL);

if (applied.length === 0) {
  console.log('Banco já está atualizado. Nenhuma migração nova.');
} else {
  console.log(`Migrações aplicadas (${applied.length}):`);
  for (const name of applied) {
    console.log(`- ${name}`);
  }
}
