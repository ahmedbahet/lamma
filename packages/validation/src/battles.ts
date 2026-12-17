import { z } from 'zod';
import { gameId } from './games';
import { operation } from './profiles';

export const teamIntent = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('create'), requestId: gameId, name: z.string().trim().min(1).max(48) }),
  z.strictObject({ op: z.literal('invite'), teamId: gameId, username: z.string().min(3).max(24) }),
  z.strictObject({ op: z.enum(['accept', 'leave']), teamId: gameId }),
]);
export type TeamIntent = z.infer<typeof teamIntent>;
export const teamSummary = z.strictObject({
  id: gameId, name: z.string(), owner: z.boolean(), accepted: z.boolean(),
  size: z.int().nonnegative(),
});
export const teamList = z.strictObject({ items: z.array(teamSummary) });
const directBattle = z.strictObject({
  mode: z.enum(['DUEL', 'FRIENDLY', 'DAILY']), requestId: gameId,
  opponent: z.string().min(3).max(24),
});
const teamBattle = z.strictObject({
  mode: z.enum(['PAIRS', 'SQUAD']), requestId: gameId, teamId: gameId, opponentTeamId: gameId,
});
export const battleCreate = z.union([directBattle, teamBattle]);
export type BattleCreate = z.infer<typeof battleCreate>;
export const battleCreated = z.strictObject({ roomId: gameId });
export const battleList = z.strictObject({
  items: z.array(z.strictObject({
    roomId: gameId, mode: z.enum(['RANKED', 'DUEL', 'PAIRS', 'SQUAD', 'FRIENDLY', 'DAILY']),
    phase: z.enum(['LOBBY', 'STARTED', 'CLOSED']),
    createdAt: z.iso.datetime(),
    scores: z.tuple([z.number(), z.number()]).nullable(),
  })),
});
export const battlePaths = {
  '/api/v1/competition/teams': {
    get: operation('listTeams', teamList),
    post: operation('manageTeam', teamList, teamIntent),
  },
  '/api/v1/competition/battles': {
    get: operation('listBattles', battleList),
    post: operation('createBattle', battleCreated, battleCreate),
  },
};
