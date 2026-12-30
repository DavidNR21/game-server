import type { Db } from '@/db/pool.js';

export type ProgressRow = {
  adventure_rank: number;
  adventure_xp: string; // bigint vem como texto
  world_level: number;
  stamina_current: number;
  stamina_max: number;
  stamina_updated_at: Date;
};

export async function insertProgress(
  db: Db,
  userId: string,
  stamina: { current: number; max: number },
): Promise<void> {
  await db.query(
    `INSERT INTO player_progress (user_id, stamina_current, stamina_max)
     VALUES ($1, $2, $3)`,
    [userId, stamina.current, stamina.max],
  );
}

export async function findProgress(db: Db, userId: string): Promise<ProgressRow | undefined> {
  const { rows } = await db.query<ProgressRow>(
    `SELECT adventure_rank, adventure_xp, world_level,
            stamina_current, stamina_max, stamina_updated_at
     FROM player_progress WHERE user_id = $1`,
    [userId],
  );
  return rows[0];
}
