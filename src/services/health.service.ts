import { getDatabaseTime } from '@/repositories/health.repository.js'

// Camada de regras: não conhece HTTP e não escreve SQL.
export function getStatus() {
  return { status: 'ok', time: new Date().toISOString() };
}

export async function checkDatabase() {
  const dbTime = await getDatabaseTime();
  return { status: 'ok', dbTime: dbTime.toISOString() };
}
