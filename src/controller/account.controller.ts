import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { authOf, requireAccount } from '@/plugins/auth.js';
import { meSchema } from '@/schemas/account.schema.js';
import { getMe } from '@/services/account.service.js';

export async function accountController(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  api.get(
    '/me',
    {
      onRequest: requireAccount(),
      schema: {
        tags: ['Conta'],
        summary: 'Dados da conta logada: perfil, progresso e saldos',
        security: [{ bearerAuth: [] }],
        response: { 200: meSchema },
      },
    },
    async (request) => getMe(authOf(request).userId),
  );
}
