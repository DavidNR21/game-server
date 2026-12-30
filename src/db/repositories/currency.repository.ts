import type { Db } from '@/db/pool.js';

// Soma um valor ao saldo e registra o movimento no livro-razão.
// Deve ser chamado DENTRO de uma transação (withTx), para saldo e livro-razão andarem juntos.
export async function addCurrency(
  db: Db,
  userId: string,
  currency: string,
  amount: number,
  reason: string,
  ref?: string,
): Promise<string> {
  const { rows } = await db.query<{ amount: string }>(
    `INSERT INTO currencies (user_id, currency, amount)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, currency)
     DO UPDATE SET amount = currencies.amount + EXCLUDED.amount
     RETURNING amount`,
    [userId, currency, amount],
  );
  const balance = rows[0]?.amount;
  if (balance === undefined) {
    throw new Error('O banco não devolveu o saldo.');
  }

  await db.query(
    `INSERT INTO currency_ledger (user_id, currency, delta, balance_after, reason, ref)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [userId, currency, amount, balance, reason, ref ?? null],
  );

  return balance;
}

// Saldos do jogador: { COIN: "1000", GEM: "0" } (texto, porque bigint não cabe em número do JavaScript).
export async function getWallet(db: Db, userId: string): Promise<Record<string, string>> {
  const { rows } = await db.query<{ currency: string; amount: string }>(
    'SELECT currency, amount FROM currencies WHERE user_id = $1 ORDER BY currency',
    [userId],
  );
  return Object.fromEntries(rows.map((row) => [row.currency, row.amount]));
}
