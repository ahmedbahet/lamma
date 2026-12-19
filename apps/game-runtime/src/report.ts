import type { Transaction } from '@lamma/database';
import { events, safetyReportSource } from '@lamma/event-contracts';
import { reportReason } from '@lamma/validation';

// Called only after the engine has accepted the participant's action.
export async function recordDrawingReport(tx: Transaction, input: {
  gameId: string; action: unknown; actionId: string; matchId: string; round: number; reporterId: string | null; guestSeatId?: string | null;
}) {
  if (input.gameId !== 'draw-and-guess' || Boolean(input.reporterId) === Boolean(input.guestSeatId) ||
    !input.action || typeof input.action !== 'object' || !('kind' in input.action) || input.action.kind !== 'report') return;
  const round = await tx.gameRound.findUniqueOrThrow({
    where: { matchId_number: { matchId: input.matchId, number: input.round } },
  });
  await tx.gameSubmissionReport.create({ data: {
    actionId: input.actionId, roundId: round.id, reporterId: input.reporterId, guestSeatId: input.guestSeatId ?? null,
    reason: reportReason.parse('reason' in input.action ? input.action.reason : 'other'),
  } });
  const payload = safetyReportSource.parse({
    source: 'game_submission', sourceKey: input.actionId, subjectId: round.id,
    ...(input.reporterId ? { reporterId: input.reporterId } : { guestSeatId: input.guestSeatId }),
  });
  await tx.outboxEvent.create({ data: {
    eventType: events.safetyReportSubmitted, schemaVersion: 1,
    aggregateId: input.reporterId ?? input.guestSeatId!, correlationId: round.id, payload,
  } });
}
