import { pool } from '@/db/pool.js';
import { getWallet } from '@/db/repositories/currency.repository.js';
import { findProgress } from '@/db/repositories/progress.repository.js';
import { findById } from '@/db/repositories/user.repository.js';
import { notFound } from '@/errors/app-error.js';

// Retrato da conta: perfil, progresso e saldos.
export async function getMe(userId: string) {
  const user = await findById(pool, userId);
  const progress = await findProgress(pool, userId);
  if (!user || !progress) {
    throw notFound('Conta não encontrada.');
  }

  const wallet = await getWallet(pool, userId);

  return {
    id: user.id,
    username: user.username,
    role: user.role,
    adventureRank: progress.adventure_rank,
    adventureXp: progress.adventure_xp,
    worldLevel: progress.world_level,
    // Valor guardado no banco. A regeneração com o tempo entra quando fizermos a stamina.
    stamina: {
      current: progress.stamina_current,
      max: progress.stamina_max,
      updatedAt: progress.stamina_updated_at.toISOString(),
    },
    wallet,
  };
}
