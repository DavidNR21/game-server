import { decodeJwt } from 'jose';
import { gameRules } from '@/config/rules.js';
import { isUniqueViolation } from '@/db/errors.js';
import { pool, withTx } from '@/db/pool.js';
import { writeAudit } from '@/db/repositories/audit.repository.js';
import { addCurrency } from '@/db/repositories/currency.repository.js';
import { insertProgress } from '@/db/repositories/progress.repository.js';
import { findById, findByUsername, insertUser } from '@/db/repositories/user.repository.js';
import { AppError, conflict, unauthorized } from '@/errors/app-error.js';
import { hashPassword, verifyPassword } from '@/security/password.js';
import { type AuthInfo, type Role, signAccessToken } from '@/security/token.js';

export type PublicUser = { id: string; username: string; role: Role };
export type Session = { token: string; expiresAt: string; user: PublicUser };

async function createSession(user: PublicUser): Promise<Session> {
  const token = await signAccessToken({ userId: user.id, role: user.role });
  const exp = decodeJwt(token).exp;
  if (exp === undefined) {
    throw new Error('Token gerado sem data de validade.');
  }
  return {
    token,
    expiresAt: new Date(exp * 1000).toISOString(),
    user: { id: user.id, username: user.username, role: user.role },
  };
}

export async function register(input: { username: string; password: string }): Promise<Session> {
  // O hash é lento de propósito: calculamos ANTES de abrir a transação,
  // para não segurar uma conexão do banco durante esse tempo.
  const passwordHash = await hashPassword(input.password);

  try {
    const user = await withTx(async (db) => {
      const created = await insertUser(db, input.username, passwordHash);

      const stamina = gameRules.account.startingStamina;
      await insertProgress(db, created.id, { current: stamina, max: stamina });

      for (const reward of gameRules.starterRewards) {
        await addCurrency(db, created.id, reward.id, reward.amount, 'STARTER_REWARD');
      }

      await writeAudit(db, created.id, 'account.created', { username: created.username });
      return created;
    });

    return await createSession(user);
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw conflict('USERNAME_TAKEN', 'Esse nome de usuário já existe.');
    }
    throw err;
  }
}

// Hash de uma senha qualquer, usado para gastar o mesmo tempo quando o usuário não existe.
let dummyHash: string | undefined;
async function getDummyHash(): Promise<string> {
  dummyHash ??= await hashPassword('senha-falsa-para-igualar-o-tempo');
  return dummyHash;
}

export async function login(input: { username: string; password: string }): Promise<Session> {
  const user = await findByUsername(pool, input.username);

  // Sempre conferimos uma senha, mesmo se o usuário não existir: assim o tempo de resposta
  // não revela quais nomes de usuário existem.
  const valid = await verifyPassword(user?.password_hash ?? (await getDummyHash()), input.password);

  if (!user || !valid) {
    await writeAudit(pool, user?.id ?? null, 'auth.login_failed', {
      username: input.username.slice(0, 20),
    });
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Usuário ou senha inválidos.');
  }

  if (user.banned) {
    await writeAudit(pool, user.id, 'auth.login_blocked', { reason: 'banned' });
    throw new AppError(403, 'ACCOUNT_BANNED', 'Esta conta está suspensa.');
  }

  await writeAudit(pool, user.id, 'auth.login');
  return createSession(user);
}

// Usado em toda rota protegida: confirma no banco que a conta existe e não está banida.
// O papel (jogador ou admin) vem do banco, e não do token, para mudanças valerem na hora.
export async function getActiveAccount(userId: string): Promise<AuthInfo> {
  const user = await findById(pool, userId);
  if (!user) {
    throw unauthorized('Conta não encontrada.');
  }
  if (user.banned) {
    throw new AppError(403, 'ACCOUNT_BANNED', 'Esta conta está suspensa.');
  }
  return { userId: user.id, role: user.role };
}
