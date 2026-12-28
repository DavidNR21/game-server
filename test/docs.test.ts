import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('documentação da API', () => {
  it('fica desligada por padrão (nos testes e em produção)', async () => {
    const { buildApp } = await import('@/app.js');
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/docs/json' });

    expect(res.statusCode).toBe(404);

    await app.close();
  });

  it('quando ligada, gera o OpenAPI com as rotas e a página do Swagger', async () => {
    vi.stubEnv('DOCS_ENABLED', 'true');
    vi.resetModules();
    const { buildApp } = await import('@/app.js');
    const app = await buildApp();

    const json = await app.inject({ method: 'GET', url: '/docs/json' });
    const page = await app.inject({ method: 'GET', url: '/docs' });

    expect(json.statusCode).toBe(200);
    expect(json.json().openapi).toMatch(/^3\./);
    expect(json.json().paths['/health']).toBeDefined();
    expect(page.statusCode).toBe(200);
    expect(page.headers['content-type']).toContain('text/html');

    await app.close();
  });
});
