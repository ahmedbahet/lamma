import { leaderboardPage, seasonList } from '@lamma/validation';
import { call } from './profiles';

export const competition = {
  seasons: () => call('competition/seasons', seasonList),
  leaderboard(slug: string, seasonId?: string, cursor?: string) {
    const params = new URLSearchParams({ slug });
    if (seasonId) params.set('seasonId', seasonId);
    if (cursor) params.set('cursor', cursor);
    return call('competition/leaderboard?' + params, leaderboardPage);
  },
};
