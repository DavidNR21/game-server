import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { buildApp } from '@/app.js';
import { authenticate, requireRole } from '@/plugins/auth.js';
import { hashPassword, verifyPassword } from '@/security/password.js';
import { signAccessToken, verifyAccessToken } from '@/security/token.js';

describe('senhas', () => {
  it('confere a senha certa e recusa a errada', async () => {
    const hash = await hashPassword('minha-senha-segura');

    expect(hash).not.toContain('minha-senha-segura');
    expect(await verifyPassword(hash, 'minha-senha-segura')).toBe(true);
    expect(await verifyPassword(hash, 'outra-senha')).toBe(false);
  });

  it('a mesma senha gera hashes diferentes', async () => {
    const a = await hashPassword('repetida');
    const b = await hashPassword('repetida');

    expect(a).not.toBe(b);
  });

  it('hash malformado conta como senha errada', async () => {
    expect(await verifyPassword('isso-nao-e-um-hash', 'qualquer')).toBe(false);
  });
});

describe('token de acesso', () => {
  it('assina e confere ida e volta', async () => {
    const token = await signAccessToken({ userId: 'u-1', role: 'player' });

    expect(await verifyAccessToken(token)).toEqual({ userId: 'u-1', role: 'player' });
  });

  it('recusa token adulterado', async () => {
    const token = await signAccessToken({ userId: 'u-1', role: 'player' });
    const adulterado = `${token.slice(0, -3)}abc`;

    await expect(verifyAccessToken(adulterado)).rejects.toMatchObject({ statusCode: 401 });
  });

  it('recusa token assinado com outro segredo', async () => {
    const forjado = await new SignJWT({ role: 'admin' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('u-1')
      .setIssuer('game-server')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode('um-segredo-diferente-com-mais-de-32-caracteres'));

    await expect(verifyAccessToken(forjado)).rejects.toMatchObject({ statusCode: 401 });
  });

  it('recusa token expirado', async () => {
    const expirado = await new SignJWT({ role: 'player' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('u-1')
      .setIssuer('game-server')
      .setIssuedAt(Math.floor(Date.now() / 1000) - 7200)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 3600)
      .sign(new TextEncoder().encode(process.env.JWT_SECRET ?? ''));

    await expect(verifyAccessToken(expirado)).rejects.toMatchObject({ statusCode: 401 });
  });
});

describe('proteção de rotas', () => {
  async function appComRotas() {
    const app = await buildApp();
    app.get('/_teste/privada', { onRequest: authenticate }, async (request) => ({
      userId: request.auth?.userId,
    }));
    app.get('/_teste/admin', { onRequest: requireRole('admin') }, async () => ({ ok: true }));
    return app;
  }

  it('sem token devolve 401 no formato padrão', async () => {
    const app = await appComRotas();

    const res = await app.inject({ method: 'GET', url: '/_teste/privada' });

    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('UNAUTHORIZED');

    await app.close();
  });

  it('com token válido entra e sabe quem é o jogador', async () => {
    const app = await appComRotas();
    const token = await signAccessToken({ userId: 'u-42', role: 'player' });

    const res = await app.inject({
      method: 'GET',
      url: '/_teste/privada',
      headers: { authorization: `Bearer ${token}` },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().userId).toBe('u-42');

    await app.close();
  });

  it('jogador comum não acessa rota de admin (403), admin acessa', async () => {
    const app = await appComRotas();
    const jogador = await signAccessToken({ userId: 'u-1', role: 'player' });
    const admin = await signAccessToken({ userId: 'u-2', role: 'admin' });

    const negado = await app.inject({
      method: 'GET',
      url: '/_teste/admin',
      headers: { authorization: `Bearer ${jogador}` },
    });
    const permitido = await app.inject({
      method: 'GET',
      url: '/_teste/admin',
      headers: { authorization: `Bearer ${admin}` },
    });

    expect(negado.statusCode).toBe(403);
    expect(permitido.statusCode).toBe(200);

    await app.close();
  });
});

describe('cabeçalhos', () => {
  it('toda resposta devolve x-request-id e impede cache', async () => {
    const app = await buildApp();

    const res = await app.inject({
      method: 'GET',
      url: '/health',
      headers: { 'x-request-id': 'abc-123' },
    });

    expect(res.headers['x-request-id']).toBe('abc-123');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');

    await app.close();
  });
});
