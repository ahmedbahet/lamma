import {
  battleCreate, battleCreated, battleList, leaderboardPage, seasonList, teamIntent, teamList,
  type BattleCreate, type TeamIntent,
} from '@lamma/validation';
import { call } from './profiles';

export const competition = {
  battles: () => call('competition/battles', battleList),
  challenge: (input: BattleCreate) => call('competition/battles', battleCreated, battleCreate.parse(input)),
  teams: () => call('competition/teams', teamList),
  manageTeam: (input: TeamIntent) => call('competition/teams', teamList, teamIntent.parse(input)),
  seasons: () => call('competition/seasons', seasonList),
  leaderboard(slug: string, seasonId?: string, cursor?: string) {
    const params = new URLSearchParams({ slug });
    if (seasonId) params.set('seasonId', seasonId);
    if (cursor) params.set('cursor', cursor);
    return call('competition/leaderboard?' + params, leaderboardPage);
  },
};
