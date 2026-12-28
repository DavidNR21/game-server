import Fastify from 'fastify';
import { healthController } from '@/controller/health.controller.js'

export function buildApp() {
  const app = Fastify({ logger: true });

  app.register(healthController);

  return app;
}
