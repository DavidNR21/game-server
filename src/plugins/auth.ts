import type { FastifyRequest } from 'fastify';
import { forbidden, unauthorized } from '@/errors/app-error.js';
import { type AuthInfo, type Role, verifyAccessToken } from '@/security/token.js';
import { getActiveAccount } from '@/services/auth.service.js';

declare module 'fastify' {
  interface FastifyRequest {
    // Preenchido pelo authenticate: quem está fazendo a requisição.
    auth?: AuthInfo;
  }
}

// Só confere o token (assinatura e validade), sem consultar o banco.
// Uso numa rota: { onRequest: authenticate }
export async function authenticate(request: FastifyRequest): Promise<void> {
  const header = request.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    throw unauthorized();
  }
  request.auth = await verifyAccessToken(header.slice('Bearer '.length));
}

// Só confere o token e o papel, sem consultar o banco.
// Uso numa rota: { onRequest: requireRole('admin') }
export function requireRole(role: Role) {
  return async (request: FastifyRequest): Promise<void> => {
    await authenticate(request);
    if (request.auth?.role !== role) {
      throw forbidden();
    }
  };
}

// USADO NAS ROTAS DO JOGO: confere o token E consulta o banco (a conta existe? está banida?).
// O papel passa a vir do banco. Uso: { onRequest: requireAccount() } ou requireAccount('admin').
export function requireAccount(role?: Role) {
  return async (request: FastifyRequest): Promise<void> => {
    await authenticate(request);
    const auth = request.auth;
    if (!auth) {
      throw unauthorized();
    }
    const account = await getActiveAccount(auth.userId);
    request.auth = account;
    if (role && account.role !== role) {
      throw forbidden();
    }
  };
}

// Devolve quem está logado dentro de uma rota protegida.
export function authOf(request: FastifyRequest): AuthInfo {
  if (!request.auth) {
    throw unauthorized();
  }
  return request.auth;
}
