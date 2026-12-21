import type { database } from '@lamma/database';

type DB = ReturnType<typeof database>;
// The caller has authenticated the seat. Do not reveal whether an option was player-authored while voting is active.
export async function gameReportStatusForSeat(db: DB, input: {
  matchId: string; round: number; reportId: string; reporterId: string | null; guestSeatId: string | null;
}) {
  const round = await db.gameRound.findUnique({ where: { matchId_number: { matchId: input.matchId, number: input.round } } });
  if (!round?.endedAt) return 'pending' as const;
  const report = await db.visibleGameReport.findFirst({ where: {
    id: input.reportId, roundId: round.id, reporterId: input.reporterId, guestSeatId: input.guestSeatId,
  }, select: { id: true } });
  return report ? 'recorded' as const : 'not_recorded' as const;
}
