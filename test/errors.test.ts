import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { buildApp } from '@/app.js';
import { conflict } from '@/errors/app-error.js';

describe('tratamento padrão de erros', () => {
  it('rota inexistente devolve 404 no formato padrão', async () => {
    const app = buildApp();

    const res = await app.inject({ method: 'GET', url: '/nao-existe' });

    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
    expect(res.json().error.requestId).toBeTypeOf('string');

    await app.close();
  });

  it('AppError vira a resposta com o código e o status definidos', async () => {
    const app = buildApp();
    app.get('/_teste/conflito', async () => {
      throw conflict('USERNAME_TAKEN', 'Esse nome de usuário já existe.');
    });

    const res = await app.inject({ method: 'GET', url: '/_teste/conflito' });

    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('USERNAME_TAKEN');
    expect(res.json().error.message).toBe('Esse nome de usuário já existe.');

    await app.close();
  });

  it('dados inválidos (Zod) viram 400 com a lista de campos', async () => {
    const app = buildApp();
    const schema = z.object({ username: z.string().min(3) });
    app.post('/_teste/validacao', async (request) => schema.parse(request.body));

    const res = await app.inject({
      method: 'POST',
      url: '/_teste/validacao',
      payload: { username: 'a' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
    expect(res.json().error.details[0].field).toBe('username');

    await app.close();
  });

  it('JSON inválido devolve 400 no formato padrão', async () => {
    const app = buildApp();
    app.post('/_teste/json', async () => ({ ok: true }));

    const res = await app.inject({
      method: 'POST',
      url: '/_teste/json',
      headers: { 'content-type': 'application/json' },
      payload: '{ isso não é json',
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('BAD_REQUEST');

    await app.close();
  });

  it('corpo acima do limite devolve 413', async () => {
    const app = buildApp();
    app.post('/_teste/grande', async () => ({ ok: true }));

    const res = await app.inject({
      method: 'POST',
      url: '/_teste/grande',
      payload: { texto: 'x'.repeat(70 * 1024) },
    });

    expect(res.statusCode).toBe(413);
    expect(res.json().error.code).toBe('PAYLOAD_TOO_LARGE');

    await app.close();
  });

  it('erro inesperado devolve 500 sem vazar a causa', async () => {
    const app = buildApp();
    app.get('/_teste/bug', async () => {
      throw new Error('senha-do-banco-vazou');
    });

    const res = await app.inject({ method: 'GET', url: '/_teste/bug' });

    expect(res.statusCode).toBe(500);
    expect(res.json().error.code).toBe('INTERNAL_ERROR');
    expect(res.body).not.toContain('senha-do-banco-vazou');

    await app.close();
  });
});
