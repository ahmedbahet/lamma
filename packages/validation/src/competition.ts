import { z } from 'zod';
import { gameId } from './games';
import { operation } from './profiles';

export const rankedGames = ['xo', 'four-in-a-row'] as const;
export const seasonSummary = z.strictObject({
  id: gameId,
  number: z.int().positive(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
});
export const seasonList = z.strictObject({ items: z.array(seasonSummary) });
export const leaderboardQuery = z.strictObject({
  slug: z.enum(rankedGames),
  seasonId: gameId.optional(),
  cursor: z.string().regex(/^\d+\.\d+$/).max(38).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(25),
});
export type LeaderboardQuery = z.output<typeof leaderboardQuery>;
export const ladderEntry = z.strictObject({
  username: z.string(),
  rating: z.int().nonnegative(),
  games: z.int().positive(),
  tier: z.enum(['bronze', 'silver', 'gold', 'platinum', 'diamond', 'legend']),
  provisional: z.boolean(),
});
export const leaderboardPage = z.strictObject({
  items: z.array(ladderEntry),
  nextCursor: z.string().nullable(),
});
export const competitionPaths = {
  '/api/v1/competition/seasons': { get: operation('listSeasons', seasonList) },
  '/api/v1/competition/leaderboard': {
    get: {
      ...operation('readLeaderboard', leaderboardPage),
      parameters: Object.entries(leaderboardQuery.shape).map(([name, schema]) => ({
        name, in: 'query', required: name === 'slug', schema: z.toJSONSchema(schema),
      })),
    },
  },
};
