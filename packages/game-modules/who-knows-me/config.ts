import { z } from 'zod';
export const config = z.object({ rounds: z.int().min(1).max(8), timerMs: z.int().min(1000) });
export const reward = 100;
