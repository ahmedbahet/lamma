import { z } from 'zod';
const field = z.string().trim().min(1).max(240);
export const question = z
  .strictObject({
    prompt: field,
    a: field,
    b: field,
    c: field,
    d: field,
    correct: z.enum(['a', 'b', 'c', 'd']),
    category: field,
    difficulty: field,
    source: field,
  })
  .refine((q) => new Set([q.a, q.b, q.c, q.d]).size === 4);
export const rows = z.array(question).min(1).max(100);
export const questionImport = z.strictObject({
  locale: z.enum(['ar-EG', 'en']),
  data: z.union([rows, z.string().min(1).max(80000)]),
});
export const imported = z.strictObject({ inserted: z.int().min(0).max(100) });
export type ImportInput = z.infer<typeof questionImport>;
