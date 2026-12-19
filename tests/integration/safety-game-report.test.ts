import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { matchFixture } from './game-fixture';
import { recordDrawingReport } from '../../apps/game-runtime/src/report';
import { projectSafetyReport } from '../../apps/worker/src/safety-report';
import { events } from '../../packages/event-contracts/src';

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
