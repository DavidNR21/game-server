import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '@/app.js';
import { pool } from '@/db/pool.js';

beforeEach(async () => {
  await pool.query('TRUNCATE users CASCADE');
});

afterAll(async () => {
  await pool.end();
});

async function register(app: Awaited<ReturnType<typeof buildApp>>, username: string) {
  return app.inject({
    method: 'POST',
    url: '/v1/auth/register',
    payload: { username, password: 'senha-segura-123' },
  });
}

describe('cadastro', () => {
  it('cria a conta, dá o bônus inicial e devolve o token', async () => {
    const app = await buildApp();

    const res = await register(app, 'David_01');

    expect(res.statusCode).toBe(201);
    expect(res.json().token).toBeTypeOf('string');
    expect(res.json().user.username).toBe('David_01');

    const me = await app.inject({
      method: 'GET',
      url: '/v1/me',
      headers: { authorization: `Bearer ${res.json().token}` },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().wallet).toEqual({ COIN: '1000' });
    expect(me.json().stamina).toMatchObject({ current: 100, max: 100 });
    expect(me.json().adventureRank).toBe(1);

    await app.close();
  });

  it('o bônus inicial fica registrado no livro-razão e na auditoria', async () => {
    const app = await buildApp();
    await register(app, 'maria');

    const ledger = await pool.query(
      'SELECT currency, delta, balance_after, reason FROM currency_ledger',
    );
    const audit = await pool.query("SELECT action FROM audit_log WHERE action = 'account.created'");

    expect(ledger.rows).toEqual([
      { currency: 'COIN', delta: '1000', balance_after: '1000', reason: 'STARTER_REWARD' },
    ]);
    expect(audit.rowCount).toBe(1);

    await app.close();
  });

  it('recusa nome repetido, sem diferenciar maiúsculas', async () => {
    const app = await buildApp();
    await register(app, 'Jogador');

    const res = await register(app, 'JOGADOR');

    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('USERNAME_TAKEN');

    await app.close();
  });

  it('recusa nome e senha inválidos com a lista de campos', async () => {
    const app = await buildApp();

    const res = await app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      payload: { username: 'a b', password: 'curta' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
    const campos = res.json().error.details.map((d: { field: string }) => d.field);
    expect(campos).toEqual(expect.arrayContaining(['username', 'password']));

    await app.close();
  });

  it('com 10 cadastros simultâneos do mesmo nome, só um vence', async () => {
    const app = await buildApp();

    const results = await Promise.all(Array.from({ length: 10 }, () => register(app, 'corrida')));
    const codes = results.map((r) => r.statusCode).sort();

    expect(codes.filter((c) => c === 201)).toHaveLength(1);
    expect(codes.filter((c) => c === 409)).toHaveLength(9);
    const users = await pool.query('SELECT count(*)::int AS total FROM users');
    expect(users.rows[0].total).toBe(1);

    await app.close();
  });
});

describe('login', () => {
  it('entra com a senha certa', async () => {
    const app = await buildApp();
    await register(app, 'login_ok');

    const res = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      payload: { username: 'LOGIN_OK', password: 'senha-segura-123' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().token).toBeTypeOf('string');
    expect(res.json().expiresAt).toBeTypeOf('string');

    await app.close();
  });

  it('senha errada e usuário inexistente dão a MESMA resposta', async () => {
    const app = await buildApp();
    await register(app, 'existe');

    const senhaErrada = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      payload: { username: 'existe', password: 'senha-errada-123' },
    });
    const naoExiste = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      payload: { username: 'fantasma', password: 'senha-segura-123' },
    });

    expect(senhaErrada.statusCode).toBe(401);
    expect(naoExiste.statusCode).toBe(401);
    expect(senhaErrada.json().error.code).toBe('INVALID_CREDENTIALS');
    expect(naoExiste.json().error.message).toBe(senhaErrada.json().error.message);

    await app.close();
  });

  it('conta banida não entra e o token antigo deixa de valer', async () => {
    const app = await buildApp();
    const created = await register(app, 'banido');
    const token = created.json().token;

    await pool.query("UPDATE users SET banned = true WHERE username = 'banido'");

    const login = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      payload: { username: 'banido', password: 'senha-segura-123' },
    });
    const me = await app.inject({
      method: 'GET',
      url: '/v1/me',
      headers: { authorization: `Bearer ${token}` },
    });

    expect(login.statusCode).toBe(403);
    expect(login.json().error.code).toBe('ACCOUNT_BANNED');
    expect(me.statusCode).toBe(403);

    await app.close();
  });
});

describe('rota protegida /v1/me', () => {
  it('sem token devolve 401', async () => {
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/v1/me' });

    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('UNAUTHORIZED');

    await app.close();
  });
});
