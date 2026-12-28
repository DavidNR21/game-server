import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { checkDatabase, getStatus } from '@/services/health.service.js';

// Camada HTTP: recebe a requisição, chama o service e devolve a resposta.
// O "schema" de cada rota valida a entrada, filtra a saída e gera a documentação.
export async function healthController(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  api.get(
    '/health',
    {
      schema: {
        tags: ['Saúde'],
        summary: 'Confere se o servidor está no ar',
        response: { 200: z.object({ status: z.string(), time: z.string() }) },
      },
    },
    async () => getStatus(),
  );

  api.get(
    '/health/db',
    {
      schema: {
        tags: ['Saúde'],
        summary: 'Confere se o servidor consegue falar com o banco',
        response: { 200: z.object({ status: z.string(), dbTime: z.string() }) },
      },
    },
    async () => checkDatabase(),
  );
}
