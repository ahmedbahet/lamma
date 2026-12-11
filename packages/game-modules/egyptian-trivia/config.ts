import { z } from 'zod';
export const config = z.object({
  rounds: z.literal(10).default(10),
  timerMs: z.literal(15000).default(15000),
  accuracyOnly: z.boolean().default(false),
});
export const base = 100,
  bonus = 50;
