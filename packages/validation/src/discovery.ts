import { z } from 'zod';
import { operation } from './profiles';
const word = z.string().trim().max(80);
export const discoveryPreferences = z.strictObject({
  language: word,
  governorate: word,
  games: z.array(word.min(1)).max(20),
  disclosed: z.boolean(),
});
export type DiscoveryPreferences = z.infer<typeof discoveryPreferences>;
export const discoveryQuery = z.strictObject({
  interest: word.min(1).optional(),
  language: word.min(1).optional(),
  governorate: word.min(1).optional(),
  game: word.min(1).optional(),
  minMutualFriends: z.coerce.number().int().min(1).max(25).optional(),
  cursor: z.uuidv7().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type DiscoveryQuery = z.infer<typeof discoveryQuery>;
export const discoveryCard = z.strictObject({
  userId: z.uuidv7(),
  username: z.string(),
  displayName: z.string(),
  interests: z.array(z.string()),
  mutualFriends: z.number().int().nonnegative().optional(),
  recentPlayer: z.boolean(),
});
export const discoveryResults = z.strictObject({
  data: z.array(discoveryCard),
  nextCursor: z.uuidv7().nullable(),
});
export const discoveryPaths = {
  '/api/v1/discover/users': {
    get: {
      ...operation('discoverUsers', discoveryResults),
      parameters: [
        'interest',
        'language',
        'governorate',
        'game',
        'minMutualFriends',
        'cursor',
        'limit',
      ].map((name) => ({ name, in: 'query', required: false, schema: { type: 'string' } })),
    },
  },
  '/api/v1/discover/preferences': {
    get: operation('getDiscoveryPreferences', discoveryPreferences),
    post: operation('setDiscoveryPreferences', discoveryPreferences, discoveryPreferences),
  },
};
