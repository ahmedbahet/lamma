import { z } from 'zod';
export const settings = z.object({ rounds: z.int().min(1).max(20), timerMs: z.int().min(1000) });
export const answerPoints = 100;
