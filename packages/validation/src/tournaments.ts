import { z } from 'zod';
import { rankedGames } from './competition';
import { gameId } from './games';
import { operation } from './profiles';

export const tournamentFormat = z.enum(['SINGLE', 'DOUBLE', 'ROUND_ROBIN', 'GROUPS']);
export const tournamentStatus = z.enum([
  'DRAFT', 'PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED',
  'SEEDED', 'ACTIVE', 'COMPLETED', 'CANCELED', 'ARCHIVED',
]);
const reason = z.string().trim().min(5).max(500);
export const tournamentCreate = z.strictObject({
  requestId: gameId,
  title: z.string().trim().min(1).max(72),
  slug: z.enum(rankedGames),
  format: tournamentFormat,
  capacity: z.int().min(2).max(32),
  minRating: z.int().min(0).max(5000),
  seeding: z.enum(['RATING', 'REGISTRATION']),
  tieBreak: z.enum(['SEED', 'REPLAY']),
  reward: z.enum(['BADGE', 'TITLE']).optional(),
  opensAt: z.iso.datetime(),
  closesAt: z.iso.datetime(),
  startsAt: z.iso.datetime(),
  matchWindow: z.int().min(5).max(1440),
});
export type TournamentCreate = z.infer<typeof tournamentCreate>;
export const tournamentAction = z.discriminatedUnion('op', [
  z.strictObject({ op: z.enum(['publish', 'open', 'close', 'seed', 'activate', 'register', 'withdraw', 'cancel', 'archive']) }),
  z.strictObject({ op: z.enum(['play', 'forfeit', 'noShow']), matchId: gameId }),
  z.strictObject({ op: z.literal('dispute'), matchId: gameId, requestId: gameId, reason }),
  z.strictObject({ op: z.literal('review'), matchId: gameId, requestId: gameId, disputeId: gameId.optional(), winnerId: gameId.nullable(), reason }),
]);
export type TournamentAction = z.infer<typeof tournamentAction>;
export const tournamentSummary = z.strictObject({
  id: gameId, title: z.string(), format: tournamentFormat, status: tournamentStatus, owner: z.boolean(),
  opensAt: z.iso.datetime(), closesAt: z.iso.datetime(), startsAt: z.iso.datetime(),
  capacity: z.int(), registered: z.int(), entered: z.boolean(),
});
export const tournamentList = z.strictObject({ items: z.array(tournamentSummary) });
export const tournamentView = tournamentSummary.extend({
  slug: z.enum(rankedGames),
  reward: z.enum(['BADGE', 'TITLE']).nullable(),
  champion: z.int().positive().nullable(),
  matches: z.array(z.strictObject({
    id: gameId, round: z.int().positive(), group: z.int().nullable(),
    seedA: z.int().positive(), seedB: z.int().positive(),
    entryA: gameId, entryB: gameId, winner: z.int().positive().nullable(),
    roomId: gameId.nullable(), mine: z.boolean(), scheduledAt: z.iso.datetime(), dueAt: z.iso.datetime(),
    outcome: z.enum(['PENDING', 'PLAYED', 'DRAW', 'FORFEIT', 'NO_SHOW', 'CORRECTED']),
  })),
  disputes: z.array(z.strictObject({
    id: gameId, matchId: gameId, reason: z.string(), status: z.enum(['OPEN', 'CORRECTED', 'DISMISSED']),
  })),
});
const params = [{ name: 'id', in: 'path', required: true, schema: z.toJSONSchema(gameId) }];
export const tournamentPaths = {
  '/api/v1/competition/tournaments': {
    get: operation('listTournaments', tournamentList),
    post: operation('createTournament', tournamentView, tournamentCreate),
  },
  '/api/v1/competition/tournaments/{id}': {
    get: { ...operation('viewTournament', tournamentView), parameters: params },
    post: { ...operation('manageTournament', tournamentView, tournamentAction), parameters: params },
  },
};
