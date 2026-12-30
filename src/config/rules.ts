import { readFileSync } from 'node:fs';
import { z } from 'zod';

// Lê e valida rules/game.json na partida do servidor.
// Se alguém quebrar o arquivo, o servidor para na hora, com a mensagem do que está errado.
// Só os campos usados pelo código são conferidos; o resto do arquivo é livre.
const schema = z.looseObject({
  account: z.looseObject({
    startingStamina: z.number().int().positive(),
    maxStamina: z.number().int().positive(),
    friendsLimit: z.number().int().positive(),
  }),
  starterRewards: z.array(
    z.object({
      type: z.literal('CURRENCY'),
      id: z.string().min(1),
      amount: z.number().int().positive(),
    }),
  ),
});

const raw = readFileSync(new URL('../../rules/game.json', import.meta.url), 'utf8');

export const gameRules = schema.parse(JSON.parse(raw));
