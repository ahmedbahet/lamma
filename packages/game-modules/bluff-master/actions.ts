import { z } from 'zod';

export const bluffIntent = z.union([
  z.strictObject({ text: z.string().trim().min(1).max(120) }),
  z.strictObject({ option: z.string().min(1) }),
]);
