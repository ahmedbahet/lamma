import { z } from 'zod';
import { operation } from './profiles';
const category = z.enum(['users', 'games', 'communities', 'rooms']);
export const searchQuery = z
  .strictObject({
    q: z.string().trim().min(2).max(100),
    category: category.optional(),
    cursor: z.uuidv7().optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    locale: z.enum(['ar-EG', 'en']).default('ar-EG'),
  })
  .refine((v) => !v.cursor || !!v.category);
export type SearchQuery = z.infer<typeof searchQuery>;
const item = z.strictObject({
  id: z.uuidv7(),
  label: z.string(),
  secondary: z.string().optional(),
});
const page = z.strictObject({ items: z.array(item), nextCursor: z.uuidv7().nullable() });
export const searchResults = z.strictObject({
  users: page,
  games: page,
  communities: page,
  rooms: page,
});
export const searchPaths = {
  '/api/v1/search': {
    get: {
      ...operation('universalSearch', searchResults),
      parameters: ['q', 'category', 'cursor', 'limit', 'locale'].map((name) => ({
        name,
        in: 'query',
        required: name === 'q',
        schema: { type: 'string' },
      })),
    },
  },
};
