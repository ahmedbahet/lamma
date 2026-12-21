import { randomUUIDv7 } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import type { Transaction } from '@lamma/database';
import { recordDrawingReport, recordVisibleSubmissionReport } from './report';
import type { Frame } from '@lamma/game-engine';
import type { Module } from '@lamma/game-modules';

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

it('persists only a visible other-player submission and queues a reference', async () => {
  const reporterId = randomUUIDv7(), playerId = randomUUIDv7(), otherId = randomUUIDv7();
  const actionId = randomUUIDv7(), matchId = randomUUIDv7(), roundId = randomUUIDv7();
  const create = vi.fn(), event = vi.fn(), findExisting = vi.fn().mockResolvedValue(null);
  const tx = {
    gameMatch: { findUnique: vi.fn().mockResolvedValue({ roomId: 'room' }) },
    gameRoomMember: { findFirst: vi.fn().mockResolvedValue({ id: otherId, userId: 'affected' }) },
    gameAction: { findUnique: vi.fn().mockResolvedValue(null) },
    gameRound: { findUniqueOrThrow: vi.fn().mockResolvedValue({ id: roundId }) },
    visibleGameReport: { findUnique: findExisting, create },
    outboxEvent: { create: event },
  } as unknown as Transaction;
  const frame = { players: [{ id: playerId }, { id: otherId }], phase: 'ROUND_ACTIVE', round: 1,
    stateVersion: 2, deadline: 100, state: {} } as Frame<unknown>;
  const game = { id: 'secret-impostor', getPlayerView: () => ({ scores: { [playerId]: 0 }, impostor: {
    stage: 'discussion', role: 'crew', category: { ar: 'صنف', en: 'category' },
    clues: [{ seat: 2, text: 'synthetic' }], remarks: [], candidates: [], answered: false,
  } }) } as unknown as Module;
  const input = { matchId, game, frame, reporterId, guestSeatId: null, now: 1,
    intent: { actionId, playerId, stateVersion: 2, action: { kind: 'report_submission', reason: 'harassment', submission: { kind: 'clue', seat: 2 } } } };
  await recordVisibleSubmissionReport(tx, input);
  expect(create).toHaveBeenCalledWith({ data: { id: actionId, roundId, reporterId, guestSeatId: null,
    targetKind: 'clue', targetKey: '2', reason: 'harassment', targetSeatId: otherId, targetAccountId: 'affected' } });
  expect(event).toHaveBeenCalledWith({ data: expect.objectContaining({ payload: {
    source: 'game_visible', sourceKey: actionId, subjectId: roundId, reporterId,
  } }) });
  await expect(recordVisibleSubmissionReport(tx, { ...input, intent: { ...input.intent, stateVersion: 1 } })).rejects.toThrow('DENIED');
  await expect(recordVisibleSubmissionReport(tx, { ...input, intent: { ...input.intent, action: { ...input.intent.action, submission: { kind: 'clue', seat: 1 } } } })).rejects.toThrow('DENIED');
  findExisting.mockResolvedValue({ round: { matchId }, reporterId, guestSeatId: null,
    targetKind: 'clue', targetKey: '2', reason: 'harassment' });
  await expect(recordVisibleSubmissionReport(tx, { ...input, intent: { ...input.intent, stateVersion: 1 } })).resolves.toBeUndefined();
  await expect(recordVisibleSubmissionReport(tx, { ...input, intent: { ...input.intent, action: { ...input.intent.action, reason: 'spam' } } })).rejects.toThrow('CONFLICT');
  expect(create).toHaveBeenCalledTimes(1);
  expect(event).toHaveBeenCalledTimes(1);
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
