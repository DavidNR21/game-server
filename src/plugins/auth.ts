import type { FastifyRequest } from 'fastify';
import { forbidden, unauthorized } from '@/errors/app-error.js';
import { type AuthInfo, type Role, verifyAccessToken } from '@/security/token.js';

declare module 'fastify' {
  interface FastifyRequest {
    // Preenchido pelo authenticate: quem está fazendo a requisição.
    auth?: AuthInfo;
  }
}

// Uso numa rota: { onRequest: authenticate }
export async function authenticate(request: FastifyRequest): Promise<void> {
  const header = request.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    throw unauthorized();
  }
  request.auth = await verifyAccessToken(header.slice('Bearer '.length));
}

// Uso numa rota: { onRequest: requireRole('admin') }
export function requireRole(role: Role) {
  return async (request: FastifyRequest): Promise<void> => {
    await authenticate(request);
    if (request.auth?.role !== role) {
      throw forbidden();
    }
  };
}
