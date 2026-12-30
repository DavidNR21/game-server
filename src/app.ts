import { randomUUID } from 'node:crypto';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { config } from '@/config/env.js';
import { healthController } from '@/controller/health.controller.js'
import { errorHandler, notFoundHandler } from '@/errors/error-handler.js';
import { registerDocs } from '@/plugins/docs.js';
import { accountController } from '@/controller/account.controller.js'
import { authController } from '@/controller/auth.controller.js'

export async function buildApp() {
  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      redact: {
        paths: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.token'],
        censor: '[REDACTED]',
      },
    },
    // Limites de segurança: corpo máximo de 64 KB e 30 s por requisição.
    bodyLimit: 64 * 1024,
    requestTimeout: 30_000,
    // Cada requisição recebe um ID (ou reaproveita o enviado pelo cliente), útil para rastrear erros.
    requestIdHeader: 'x-request-id',
    genReqId: () => randomUUID(),
  });

  // Cabeçalhos em toda resposta: devolve o ID e impede cache de dados da API.
  app.addHook('onSend', async (request, reply) => {
    reply.header('x-request-id', request.id);
    reply.header('cache-control', 'no-store');
    reply.header('x-content-type-options', 'nosniff');
  });

  // Os schemas Zod das rotas validam a entrada e filtram a saída.
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.setErrorHandler(errorHandler);
  app.setNotFoundHandler(notFoundHandler);

  // A documentação precisa ser registrada ANTES das rotas, para enxergá-las.
  if (config.DOCS_ENABLED) {
    await registerDocs(app);
  }

  // Limite geral de requisições por IP. Rotas sensíveis (login, pull) terão limites próprios.
  if (config.RATE_LIMIT_ENABLED) {
    app.register(rateLimit, { global: true, max: 100, timeWindow: '1 minute' });
  }

  app.register(healthController);
  app.register(authController, { prefix: '/v1/auth' });
  app.register(accountController, { prefix: '/v1' });

  return app;
}