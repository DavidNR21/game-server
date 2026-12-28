import type { FastifyInstance } from 'fastify';
import { jsonSchemaTransform } from 'fastify-type-provider-zod';
import { config } from '@/config/env.js';

// Só é chamado quando DOCS_ENABLED=true. Os imports dinâmicos fazem o Swagger nem ser
// carregado em produção e nos testes: menos memória e partida mais rápida.
export async function registerDocs(app: FastifyInstance) {
  const { default: swagger } = await import('@fastify/swagger');
  const { default: swaggerUi } = await import('@fastify/swagger-ui');

  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Game Server API',
        description: 'API do servidor do jogo (contas, economia, gacha, troca e mundo).',
        version: '0.1.0',
      },
      servers: [{ url: `http://127.0.0.1:${config.PORT}` }],
      components: {
        securitySchemes: {
          bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        },
      },
    },
    // Converte os schemas Zod das rotas em OpenAPI.
    transform: jsonSchemaTransform,
  });

  await app.register(swaggerUi, { routePrefix: '/docs' });
}
