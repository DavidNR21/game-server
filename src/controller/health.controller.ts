import type { FastifyInstance } from 'fastify';
import { checkDatabase, getStatus } from '@/services/health.service.js';

// Camada HTTP: recebe a requisição, chama o service e devolve a resposta.
export async function healthController(app: FastifyInstance) {
  
  app.get('/health', async () => getStatus());

  app.get('/health/db', async () => checkDatabase());
}
