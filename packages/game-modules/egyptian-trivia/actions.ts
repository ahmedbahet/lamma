import { z } from 'zod';
export const answer = z.strictObject({ option: z.enum(['a', 'b', 'c', 'd']) });
