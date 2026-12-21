import type { Transaction } from '@lamma/database';
import { events, safetyReportSource } from '@lamma/event-contracts';
import { reportReason } from '@lamma/validation';
import { drawingView, visibleSubmissionReport } from '@lamma/validation';
import type { Frame, Intent } from '@lamma/game-engine';
import type { Module } from '@lamma/game-modules';
import { canReportVisibleSubmission, visibleSubmissionAuthor } from './report-visibility';

async function registeredTarget(tx: Transaction, matchId: string, seatId?: string) {
  if (!seatId) return {};
  const match = await tx.gameMatch.findUnique({ where: { id: matchId }, select: { roomId: true } });
  if (!match) return {};
  const seat = await tx.gameRoomMember.findFirst({
    where: { id: seatId, roomId: match.roomId, guestId: null, userId: { not: null }, kicked: false },
    select: { id: true, userId: true },
  });
  return seat?.userId ? { targetSeatId: seat.id, targetAccountId: seat.userId } : {};
}

// Called only after the engine has accepted the participant's action.
export async function recordDrawingReport(tx: Transaction, input: {
  gameId: string; action: unknown; actionId: string; matchId: string; round: number; reporterId: string | null; guestSeatId?: string | null;
  game?: Module; frame?: Frame<unknown>; playerId?: string;
}) {
  if (input.gameId !== 'draw-and-guess' || Boolean(input.reporterId) === Boolean(input.guestSeatId) ||
    !input.action || typeof input.action !== 'object' || !('kind' in input.action) || input.action.kind !== 'report') return;
  const round = await tx.gameRound.findUniqueOrThrow({
    where: { matchId_number: { matchId: input.matchId, number: input.round } },
  });
  const { game, frame, playerId } = input;
  const drawers = game && frame ? frame.players.filter(({ id }) => {
    const view = drawingView.safeParse(game.getPlayerView(frame.state, id));
    return view.success && view.data.drawing.drawer;
  }) : [];
  const target = await registeredTarget(tx, input.matchId,
    drawers.length === 1 && drawers[0]!.id !== playerId ? drawers[0]!.id : undefined);
  await tx.gameSubmissionReport.create({ data: {
    actionId: input.actionId, roundId: round.id, reporterId: input.reporterId, guestSeatId: input.guestSeatId ?? null,
    reason: reportReason.parse('reason' in input.action ? input.action.reason : 'other'),
    ...target,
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

// The caller has authenticated the current seat and holds the match transaction lock.
export async function recordVisibleSubmissionReport(tx: Transaction, input: {
  matchId: string; game: Module; frame: Frame<unknown>; intent: Intent<unknown>;
  reporterId: string | null; guestSeatId: string | null; now: number;
}) {
  const { matchId, game, frame, intent, reporterId, guestSeatId, now } = input;
  const parsed = visibleSubmissionReport.parse(intent.action);
  if (Boolean(reporterId) === Boolean(guestSeatId)) throw Error('DENIED');
  const targetKey = parsed.submission.kind === 'bluff' ? parsed.submission.optionId : String(parsed.submission.seat);
  const existing = await tx.visibleGameReport.findUnique({ where: { id: intent.actionId }, include: { round: true } });
  if (existing) {
    if (existing.round.matchId !== matchId || existing.reporterId !== reporterId || existing.guestSeatId !== guestSeatId ||
      existing.targetKind !== parsed.submission.kind || existing.targetKey !== targetKey || existing.reason !== parsed.reason) throw Error('CONFLICT');
    return;
  }
  const ownSeat = frame.players.findIndex((player) => player.id === intent.playerId) + 1;
  if (intent.stateVersion !== frame.stateVersion || frame.deadline === null || now >= frame.deadline ||
    !canReportVisibleSubmission({ gameId: game.id, phase: frame.phase, playerId: intent.playerId,
      ownSeat, view: game.getPlayerView(frame.state, intent.playerId), state: frame.state, submission: parsed.submission }))
    throw Error('DENIED');
  if (await tx.gameAction.findUnique({ where: { id: intent.actionId } })) throw Error('CONFLICT');
  const round = await tx.gameRound.findUniqueOrThrow({ where: { matchId_number: { matchId, number: frame.round } } });
  const author = visibleSubmissionAuthor(frame.players, frame.state, parsed.submission);
  const target = await registeredTarget(tx, matchId, author !== intent.playerId ? author : undefined);
  const data = { id: intent.actionId, roundId: round.id, reporterId, guestSeatId,
    targetKind: parsed.submission.kind, targetKey, reason: parsed.reason, ...target };
  await tx.visibleGameReport.create({ data });
  const payload = safetyReportSource.parse({ source: 'game_visible', sourceKey: data.id, subjectId: round.id,
    ...(reporterId ? { reporterId } : { guestSeatId }) });
  await tx.outboxEvent.create({ data: { eventType: events.safetyReportSubmitted, schemaVersion: 1,
    aggregateId: reporterId ?? guestSeatId!, correlationId: round.id, payload } });
}
