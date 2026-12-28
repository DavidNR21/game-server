import { randomUUID } from 'node:crypto';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import { config } from '@/config/env.js';
import { healthController } from '@/controller/health.controller.js'
import { errorHandler, notFoundHandler } from '@/errors/error-handler.js';

export function buildApp() {
  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      // Nunca escrever segredos nos logs.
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

  app.setErrorHandler(errorHandler);
  app.setNotFoundHandler(notFoundHandler);

  // Limite geral de requisições por IP. Rotas sensíveis (login, pull) terão limites próprios.
  if (config.RATE_LIMIT_ENABLED) {
    app.register(rateLimit, { global: true, max: 100, timeWindow: '1 minute' });
  }

  app.register(healthController);

  return app;
}
