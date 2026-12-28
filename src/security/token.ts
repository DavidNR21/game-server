import { jwtVerify, SignJWT } from 'jose';
import { config } from '@/config/env.js';
import { unauthorized } from '@/errors/app-error.js';

export type Role = 'player' | 'admin';

export type AuthInfo = {
  userId: string;
  role: Role;
};

const secret = new TextEncoder().encode(config.JWT_SECRET);

// Cria o token de acesso entregue no login.
export function signAccessToken(info: AuthInfo): Promise<string> {
  return new SignJWT({ role: info.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(info.userId)
    .setIssuer(config.JWT_ISSUER)
    .setIssuedAt()
    .setExpirationTime(config.JWT_EXPIRES_IN)
    .sign(secret);
}

// Confere assinatura, emissor e validade. Aceita SOMENTE o algoritmo HS256.
export async function verifyAccessToken(token: string): Promise<AuthInfo> {
  try {
    const { payload } = await jwtVerify(token, secret, {
      issuer: config.JWT_ISSUER,
      algorithms: ['HS256'],
    });
    const role = payload.role;
    if (!payload.sub || (role !== 'player' && role !== 'admin')) {
      throw new Error('token sem os campos esperados');
    }
    return { userId: payload.sub, role };
  } catch {
    throw unauthorized('Token inválido ou expirado.');
  }
}
