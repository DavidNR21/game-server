import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Lê o .env para descobrir o banco de testes.
try {
  process.loadEnvFile('.env');
} catch {
  // sem .env: segue com as variáveis do sistema
}

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  throw new Error('Defina TEST_DATABASE_URL no .env (apontando para o banco game_test).');
}
if (testDatabaseUrl === process.env.DATABASE_URL) {
  throw new Error('TEST_DATABASE_URL não pode ser igual a DATABASE_URL: os testes apagam dados.');
}

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
    // Os testes usam SEMPRE o banco de testes, nunca o de desenvolvimento.
    // Zera e prepara o banco de testes antes de tudo.
    globalSetup: ['test/global-setup.ts'],
    env: {
      DATABASE_URL: testDatabaseUrl,
      JWT_SECRET: 'segredo-somente-para-testes-0123456789abcdef',
      RATE_LIMIT_ENABLED: 'false',
      LOG_LEVEL: 'silent',
    },
    // Os testes compartilham o mesmo banco, então rodam um arquivo por vez.
    fileParallelism: false,
  },
});