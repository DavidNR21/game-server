import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { loginBodySchema, registerBodySchema, sessionSchema } from '@/schemas/auth.schema.js';
import { login, register } from '@/services/auth.service.js';

// Limite próprio para cadastro e login: 10 tentativas por minuto, por IP.
const authRateLimit = { max: 10, timeWindow: '1 minute' };

export async function authController(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  api.post(
    '/register',
    {
      config: { rateLimit: authRateLimit },
      schema: {
        tags: ['Conta'],
        summary: 'Cria uma conta nova e já devolve o token de acesso',
        body: registerBodySchema,
        response: { 201: sessionSchema },
      },
    },
    async (request, reply) => {
      const session = await register(request.body);
      return reply.status(201).send(session);
    },
  );

  api.post(
    '/login',
    {
      config: { rateLimit: authRateLimit },
      schema: {
        tags: ['Conta'],
        summary: 'Entra na conta e devolve o token de acesso',
        body: loginBodySchema,
        response: { 200: sessionSchema },
      },
    },
    async (request) => login(request.body),
  );
}
