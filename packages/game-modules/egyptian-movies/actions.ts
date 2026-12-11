import { z } from 'zod';
export const answer = z.strictObject({ option: z.string().min(1).max(64) });
