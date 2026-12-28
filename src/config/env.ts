import { z } from 'zod';

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    DATABASE_URL: z.string().min(1, 'obrigatória'),
    JWT_SECRET: z.string().min(32, 'precisa ter pelo menos 32 caracteres'),
    JWT_EXPIRES_IN: z.string().min(2).default('1h'),
    JWT_ISSUER: z.string().min(1).default('game-server'),
    RATE_LIMIT_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    // Documentação da API (Swagger). Se não for definida, fica ligada só em desenvolvimento.
    DOCS_ENABLED: z.enum(['true', 'false']).optional(),
  })
  .transform((env) => ({
    ...env,
    DOCS_ENABLED:
      env.DOCS_ENABLED === undefined ? env.NODE_ENV === 'development' : env.DOCS_ENABLED === 'true',
  }));

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const problemas = parsed.error.issues
    .map((issue) => `- ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  throw new Error(`Configuração inválida (confira o arquivo .env):\n${problemas}`);
}

export const config = parsed.data;
