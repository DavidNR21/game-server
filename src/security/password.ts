import argon2 from 'argon2';

// Guarda senhas com Argon2id (o padrão da biblioteca já é seguro).
// O resultado inclui o "sal" aleatório: a mesma senha gera hashes diferentes.
export function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain);
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    // hash malformado ou corrompido: trata como senha errada
    return false;
  }
}
