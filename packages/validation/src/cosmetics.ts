import { z } from 'zod';

export const cosmeticCode = z.enum([
  'nile_frame',
  'cairo_night',
  'hibiscus_badge',
  'gathering_stickers',
]);
export const cosmeticKind = z.enum(['FRAME', 'THEME', 'BADGE', 'STICKERS']);
export type CosmeticCode = z.infer<typeof cosmeticCode>;
export type CosmeticKind = z.infer<typeof cosmeticKind>;
