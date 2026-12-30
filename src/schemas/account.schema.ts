import { z } from 'zod';

export const meSchema = z.object({
  id: z.string(),
  username: z.string(),
  role: z.enum(['player', 'admin']),
  adventureRank: z.number(),
  adventureXp: z.string(),
  worldLevel: z.number(),
  stamina: z.object({
    current: z.number(),
    max: z.number(),
    updatedAt: z.string(),
  }),
  // Saldo de cada moeda, como texto: { "COIN": "1000" }
  wallet: z.record(z.string(), z.string()),
});
