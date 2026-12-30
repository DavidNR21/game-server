import type { Db } from '@/db/pool.js';

// Registra uma ação na auditoria (somente inserção).
export async function writeAudit(
  db: Db,
  userId: string | null,
  action: string,
  payload: Record<string, unknown> = {},
): Promise<void> {
  await db.query('INSERT INTO audit_log (user_id, action, payload) VALUES ($1, $2, $3)', [
    userId,
    action,
    JSON.stringify(payload),
  ]);
}
