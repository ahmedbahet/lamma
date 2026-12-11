import { z } from 'zod';
export const config = z.object({
  rounds: z.int().min(1).max(20),
  timerMs: z.int().min(1000),
  categories: z.array(z.string()).default([]),
});
export const pointsPerAnswer = 100;
