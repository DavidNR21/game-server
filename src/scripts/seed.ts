import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { pool, withTx } from '@/db/pool.js';
import { hashPassword } from '@/security/password.js';

// Personagens, armas e relíquias são únicos; todo o resto empilha.
const UNIQUE_TYPES = ['CHARACTER', 'WEAPON', 'RELIC'];

const currenciesSchema = z.object({
  currencies: z.array(z.object({ id: z.string().min(1), name: z.string().min(1) })),
});

const catalogSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      type: z.enum([
        'CHARACTER',
        'WEAPON',
        'RELIC',
        'ENHANCEMENT',
        'FOOD',
        'NATURE',
        'MATERIAL',
        'QUEST',
      ]),
      rarity: z.number().int().min(1).max(5),
      tradable: z.boolean(),
      eventEndsAt: z.iso.datetime().optional(),
    }),
  ),
});

const adminSchema = z.object({
  ADMIN_USER: z.string().min(3).max(20).default('admin'),
  ADMIN_PASSWORD: z.string().min(10, 'defina ADMIN_PASSWORD no .env com pelo menos 10 caracteres'),
});

async function readRules(file: string): Promise<unknown> {
  return JSON.parse(await readFile(new URL(`../../rules/${file}`, import.meta.url), 'utf8'));
}

const currencies = currenciesSchema.parse(await readRules('currencies.json'));
const catalog = catalogSchema.parse(await readRules('catalog.json'));
const admin = adminSchema.parse(process.env);
const adminHash = await hashPassword(admin.ADMIN_PASSWORD);

await withTx(async (db) => {
  for (const currency of currencies.currencies) {
    await db.query(
      `INSERT INTO currency_types (id, name) VALUES ($1, $2)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`,
      [currency.id, currency.name],
    );
  }

  for (const item of catalog.items) {
    await db.query(
      `INSERT INTO items_catalog (id, name, type, rarity, tradable, stackable, event_ends_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name, type = EXCLUDED.type, rarity = EXCLUDED.rarity,
         tradable = EXCLUDED.tradable, stackable = EXCLUDED.stackable,
         event_ends_at = EXCLUDED.event_ends_at`,
      [
        item.id,
        item.name,
        item.type,
        item.rarity,
        item.tradable,
        !UNIQUE_TYPES.includes(item.type),
        item.eventEndsAt ?? null,
      ],
    );
  }

  const created = await db.query(
    `INSERT INTO users (username, password_hash, role)
     VALUES ($1, $2, 'admin')
     ON CONFLICT (lower(username)) DO NOTHING`,
    [admin.ADMIN_USER, adminHash],
  );

  // Todo usuário tem um registro de progresso (rank, nível do mundo, stamina).
  await db.query(
    `INSERT INTO player_progress (user_id)
     SELECT id FROM users WHERE lower(username) = lower($1)
     ON CONFLICT (user_id) DO NOTHING`,
    [admin.ADMIN_USER],
  );

  console.log(`Moedas: ${currencies.currencies.length} tipos sincronizados.`);
  console.log(`Catálogo: ${catalog.items.length} itens sincronizados.`);
  console.log(
    created.rowCount === 1
      ? `Admin "${admin.ADMIN_USER}" criado.`
      : `Admin "${admin.ADMIN_USER}" já existia (senha mantida).`,
  );
});

await pool.end();
