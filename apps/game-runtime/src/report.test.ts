import { randomUUIDv7 } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import type { Transaction } from '@lamma/database';
import { recordDrawingReport } from './report';

it('records identifier-only evidence for an accepted registered drawing report', async () => {
  const actionId = randomUUIDv7(), matchId = randomUUIDv7(), reporterId = randomUUIDv7(), roundId = randomUUIDv7();
  const createReport = vi.fn();
  const createEvent = vi.fn();
  const tx = {
    gameRound: { findUniqueOrThrow: vi.fn().mockResolvedValue({ id: roundId }) },
    gameSubmissionReport: { create: createReport },
    outboxEvent: { create: createEvent },
  } as unknown as Transaction;
  await recordDrawingReport(tx, { gameId: 'draw-and-guess', action: { kind: 'report', reason: 'privacy_violation' }, actionId, matchId, round: 1, reporterId });
  expect(createReport).toHaveBeenCalledWith({ data: { actionId, roundId, reporterId, guestSeatId: null, reason: 'privacy_violation' } });
  expect(createEvent).toHaveBeenCalledWith({ data: expect.objectContaining({ payload: {
    source: 'game_submission', sourceKey: actionId, subjectId: roundId, reporterId,
  } }) });
});

it('does not create a report for other actions, games or missing identity', async () => {
  const create = vi.fn();
  const tx = { gameSubmissionReport: { create } } as unknown as Transaction;
  const base = { actionId: randomUUIDv7(), matchId: randomUUIDv7(), round: 1, reporterId: randomUUIDv7() };
  await recordDrawingReport(tx, { ...base, gameId: 'draw-and-guess', action: { kind: 'guess' } });
  await recordDrawingReport(tx, { ...base, gameId: 'other', action: { kind: 'report' } });
  await recordDrawingReport(tx, { ...base, reporterId: null, gameId: 'draw-and-guess', action: { kind: 'report' } });
  expect(create).not.toHaveBeenCalled();
});

it('stores a guest seat reference without exposing the guest session', async () => {
  const actionId = randomUUIDv7(), matchId = randomUUIDv7(), guestSeatId = randomUUIDv7(), roundId = randomUUIDv7();
  const createReport = vi.fn(), createEvent = vi.fn();
  const tx = {
    gameRound: { findUniqueOrThrow: vi.fn().mockResolvedValue({ id: roundId }) },
    gameSubmissionReport: { create: createReport }, outboxEvent: { create: createEvent },
  } as unknown as Transaction;
  await recordDrawingReport(tx, { gameId: 'draw-and-guess', action: { kind: 'report' }, actionId, matchId, round: 1, reporterId: null, guestSeatId });
  expect(createReport).toHaveBeenCalledWith({ data: { actionId, roundId, reporterId: null, guestSeatId, reason: 'other' } });
  expect(createEvent).toHaveBeenCalledWith({ data: expect.objectContaining({ aggregateId: guestSeatId, payload: {
    source: 'game_submission', sourceKey: actionId, subjectId: roundId, guestSeatId,
  } }) });
});
