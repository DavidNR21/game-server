import { z } from 'zod';

export const registerBodySchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Use pelo menos 3 caracteres.')
    .max(20, 'Use no máximo 20 caracteres.')
    .regex(/^[A-Za-z0-9_]+$/, 'Use apenas letras, números e _.'),
  password: z
    .string()
    .min(8, 'Use pelo menos 8 caracteres.')
    .max(128, 'Use no máximo 128 caracteres.'),
});

export const loginBodySchema = z.object({
  username: z.string().trim().min(1).max(20),
  password: z.string().min(1).max(128),
});

export const sessionSchema = z.object({
  token: z.string(),
  expiresAt: z.string(),
  user: z.object({
    id: z.string(),
    username: z.string(),
    role: z.enum(['player', 'admin']),
  }),
});
