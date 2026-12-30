import type { Db } from '@/db/pool.js';
import type { Role } from '@/security/token.js';

export type UserRow = {
  id: string;
  username: string;
  role: Role;
  banned: boolean;
};

export type UserWithHash = UserRow & { password_hash: string };

export async function insertUser(db: Db, username: string, passwordHash: string): Promise<UserRow> {
  const { rows } = await db.query<UserRow>(
    `INSERT INTO users (username, password_hash)
     VALUES ($1, $2)
     RETURNING id, username, role, banned`,
    [username, passwordHash],
  );
  const row = rows[0];
  if (!row) {
    throw new Error('O banco não devolveu o usuário criado.');
  }
  return row;
}

// A busca ignora maiúsculas e minúsculas, como a regra de nome único.
export async function findByUsername(db: Db, username: string): Promise<UserWithHash | undefined> {
  const { rows } = await db.query<UserWithHash>(
    `SELECT id, username, role, banned, password_hash
     FROM users WHERE lower(username) = lower($1)`,
    [username],
  );
  return rows[0];
}

export async function findById(db: Db, id: string): Promise<UserRow | undefined> {
  const { rows } = await db.query<UserRow>(
    'SELECT id, username, role, banned FROM users WHERE id = $1',
    [id],
  );
  return rows[0];
}
