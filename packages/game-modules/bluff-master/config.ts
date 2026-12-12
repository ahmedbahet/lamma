import { z } from 'zod';

export const config = z.object({
  rounds: z.int().min(1).max(100),
  contentLocale: z.enum(['ar-EG', 'en']).default('ar-EG'),
});
export const points = { correct: 100, fooled: 50 };
