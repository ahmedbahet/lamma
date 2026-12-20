import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { matchFixture } from './game-fixture';
import { recordDrawingReport, recordVisibleSubmissionReport } from '../../apps/game-runtime/src/report';
import { projectSafetyReport } from '../../apps/worker/src/safety-report';
import { events } from '../../packages/event-contracts/src';
import type { Frame } from '../../packages/game-engine/src';
import type { Module } from '../../packages/game-modules/registry';
import { gameReportStatusForSeat } from '../../apps/realtime/src/game-report-status';
import { affectedGameAccount } from '../../apps/api/src/safety/moderation.repository';

it('persists and projects a synthetic accepted drawing report once', async () => {
  const f = await matchFixture();
  const reporterId = f.users[0]!.id;
  const actionId = randomUUIDv7();
  try {
    const round = await f.db.gameRound.create({ data: { matchId: f.match.id, number: 1, startedAt: new Date() } });
    await f.db.gameAction.create({ data: {
      id: actionId, matchId: f.match.id, stateVersion: 1, playerId: f.players[0]!.id,
      payload: { kind: 'report', reason: 'harassment' }, occurredAt: new Date(),
    } });
    await f.db.$transaction((tx) => recordDrawingReport(tx, {
      gameId: 'draw-and-guess', action: { kind: 'report', reason: 'harassment' },
      actionId, matchId: f.match.id, round: 1, reporterId,
    }));
    const event = await f.db.outboxEvent.findFirstOrThrow({
      where: { eventType: events.safetyReportSubmitted, aggregateId: reporterId },
    });
    await f.db.$transaction((tx) => projectSafetyReport(tx, event.payload));
    await f.db.$transaction((tx) => projectSafetyReport(tx, event.payload));
    const report = await f.db.safetyReport.findUniqueOrThrow({
      where: { source_sourceKey: { source: 'game_submission', sourceKey: actionId } },
      include: { evidence: true },
    });
    expect(report.reason).toBe('harassment');
    expect(report.evidence).toHaveLength(1);
    expect(report.evidence[0]?.subjectId).toBe(round.id);
  } finally {
    await f.db.outboxEvent.deleteMany({ where: { eventType: events.safetyReportSubmitted, aggregateId: reporterId } });
    await f.db.gameSubmissionReport.deleteMany({ where: { actionId } });
    await f.db.gameAction.deleteMany({ where: { matchId: f.match.id } });
    await f.db.gameRound.deleteMany({ where: { matchId: f.match.id } });
    await f.close();
  }
}, 20000);

it('persists an authorized visible clue and projects its reference once', async () => {
  const f = await matchFixture();
  const reporterId = f.users[0]!.id, playerId = f.players[0]!.id, otherId = f.players[1]!.id;
  const actionId = randomUUIDv7();
  try {
    const round = await f.db.gameRound.create({ data: { matchId: f.match.id, number: 1, startedAt: new Date() } });
    const frame = { players: [{ id: playerId }, { id: otherId }], phase: 'ROUND_ACTIVE', round: 1,
      stateVersion: 1, deadline: 100, state: {} } as Frame<unknown>;
    const game = { id: 'secret-impostor', getPlayerView: () => ({ scores: { [playerId]: 0 }, impostor: {
      stage: 'discussion', role: 'crew', category: { ar: 'صنف', en: 'category' },
      clues: [{ seat: 2, text: 'synthetic' }], remarks: [], candidates: [], answered: false,
    } }) } as unknown as Module;
    const input = { matchId: f.match.id, game, frame, reporterId, guestSeatId: null, now: 1,
      intent: { actionId, playerId, stateVersion: 1, action: { kind: 'report_submission', reason: 'spam', submission: { kind: 'clue', seat: 2 } } } };
    await f.db.$transaction((tx) => recordVisibleSubmissionReport(tx, input));
    await f.db.$transaction((tx) => recordVisibleSubmissionReport(tx, input));
    expect(await gameReportStatusForSeat(f.db, { matchId: f.match.id, round: 1, reportId: actionId, reporterId, guestSeatId: null })).toBe('pending');
    await f.db.gameRound.update({ where: { id: round.id }, data: { endedAt: new Date() } });
    expect(await gameReportStatusForSeat(f.db, { matchId: f.match.id, round: 1, reportId: actionId, reporterId, guestSeatId: null })).toBe('recorded');
    expect(await gameReportStatusForSeat(f.db, { matchId: f.match.id, round: 1, reportId: actionId, reporterId: f.users[1]!.id, guestSeatId: null })).toBe('not_recorded');
    const eventsFound = await f.db.outboxEvent.findMany({ where: { eventType: events.safetyReportSubmitted, aggregateId: reporterId } });
    expect(eventsFound).toHaveLength(1);
    await f.db.$transaction((tx) => projectSafetyReport(tx, eventsFound[0]!.payload));
    const report = await f.db.safetyReport.findUniqueOrThrow({
      where: { source_sourceKey: { source: 'game_visible', sourceKey: actionId } }, include: { evidence: true },
    });
    expect(report.evidence[0]?.subjectId).toBe(round.id);
    await expect(f.db.$transaction((tx) => affectedGameAccount(tx, 'game_visible', actionId, round.id)))
      .resolves.toBe(f.players[1]!.userId);
  } finally {
    await f.db.outboxEvent.deleteMany({ where: { eventType: events.safetyReportSubmitted, aggregateId: reporterId } });
    await f.db.visibleGameReport.deleteMany({ where: { id: actionId } });
    await f.db.gameRound.deleteMany({ where: { matchId: f.match.id } });
    await f.close();
  }
}, 20000);

it('projects a guest drawing report without using the guest session as its identity', async () => {
  const f = await matchFixture();
  const guestId = randomUUIDv7(), actionId = randomUUIDv7();
  let seatId: string | undefined;
  try {
    await f.db.session.create({
      data: { id: guestId, tokenHash: randomUUIDv7(), deviceHash: randomUUIDv7(),
        expiresAt: new Date(Date.now() + 600_000) },
    });
    await f.db.gameGuest.create({ data: { id: guestId } });
    const seat = await f.db.gameRoomMember.create({ data: { roomId: f.room.id, guestId } });
    seatId = seat.id;
    const round = await f.db.gameRound.create({ data: { matchId: f.match.id, number: 1, startedAt: new Date() } });
    await f.db.gameAction.create({ data: {
      id: actionId, matchId: f.match.id, stateVersion: 1, playerId: seat.id,
      payload: { kind: 'report', reason: 'spam' }, occurredAt: new Date(),
    } });
    await f.db.$transaction((tx) => recordDrawingReport(tx, {
      gameId: 'draw-and-guess', action: { kind: 'report', reason: 'spam' }, actionId,
      matchId: f.match.id, round: 1, reporterId: null, guestSeatId: seat.id,
    }));
    const event = await f.db.outboxEvent.findFirstOrThrow({
      where: { eventType: events.safetyReportSubmitted, aggregateId: seat.id },
    });
    expect(JSON.stringify(event.payload)).not.toContain(guestId);
    await f.db.$transaction((tx) => projectSafetyReport(tx, event.payload));
    const report = await f.db.safetyReport.findUniqueOrThrow({
      where: { source_sourceKey: { source: 'game_submission', sourceKey: actionId } },
      include: { evidence: true },
    });
    expect(report).toMatchObject({ reporterId: null, guestSeatId: seat.id, reason: 'spam' });
    expect(report.evidence[0]?.subjectId).toBe(round.id);
  } finally {
    if (seatId) await f.db.outboxEvent.deleteMany({ where: { eventType: events.safetyReportSubmitted, aggregateId: seatId } });
    await f.db.gameSubmissionReport.deleteMany({ where: { actionId } });
    await f.db.gameAction.deleteMany({ where: { matchId: f.match.id } });
    await f.db.gameRound.deleteMany({ where: { matchId: f.match.id } });
    if (seatId) await f.db.gameRoomMember.deleteMany({ where: { id: seatId } });
    await f.db.gameGuest.deleteMany({ where: { id: guestId } });
    await f.db.session.deleteMany({ where: { id: guestId } });
    await f.close();
  }
}, 20000);
