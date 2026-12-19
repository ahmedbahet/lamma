import { randomUUIDv7 } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import type { Transaction } from '@lamma/database';
import { projectSafetyReport } from './safety-report';
import { safetyReportSource } from '@lamma/event-contracts';

it('projects only a matching visible-game report reference', async () => {
  const guestSeatId = randomUUIDv7(), subjectId = randomUUIDv7(), sourceKey = randomUUIDv7();
  const find = vi.fn().mockResolvedValue({ reason: 'harassment' });
  const tx = {
    visibleGameReport: { findFirst: find },
    safetyReport: { createMany: vi.fn(), findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'report' }) },
    reportEvidence: { createMany: vi.fn() },
  } as unknown as Transaction;
  await projectSafetyReport(tx, { source: 'game_visible', sourceKey, guestSeatId, subjectId });
  expect(find).toHaveBeenCalledWith({ where: { id: sourceKey, reporterId: null, guestSeatId, roundId: subjectId } });
});

it('rejects mixed identities and guest references for non-game reports', () => {
  const reporterId = randomUUIDv7(), guestSeatId = randomUUIDv7(), subjectId = randomUUIDv7();
  expect(safetyReportSource.safeParse({ source: 'game_submission', sourceKey: 'x', reporterId, guestSeatId, subjectId }).success).toBe(false);
  expect(safetyReportSource.safeParse({ source: 'story', sourceKey: 'x', guestSeatId, subjectId }).success).toBe(false);
});

it('projects a guest report using only the guest seat reference', async () => {
  const guestSeatId = randomUUIDv7(), subjectId = randomUUIDv7(), sourceKey = randomUUIDv7();
  const find = vi.fn().mockResolvedValue({ reason: 'spam' });
  const create = vi.fn();
  const tx = {
    gameSubmissionReport: { findFirst: find },
    safetyReport: { createMany: create, findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'report' }) },
    reportEvidence: { createMany: vi.fn() },
  } as unknown as Transaction;
  await projectSafetyReport(tx, { source: 'game_submission', sourceKey, guestSeatId, subjectId });
  expect(find).toHaveBeenCalledWith({ where: { actionId: sourceKey, reporterId: null, guestSeatId, roundId: subjectId } });
  expect(create).toHaveBeenCalledWith({ data: [{ source: 'game_submission', sourceKey, reporterId: null, guestSeatId, reason: 'spam' }], skipDuplicates: true });
});

it('requires the game report to match its reporter and round', async () => {
  const reporterId = randomUUIDv7(), subjectId = randomUUIDv7(), sourceKey = randomUUIDv7();
  const find = vi.fn().mockResolvedValue(null);
  const create = vi.fn();
  const tx = {
    user: { findUnique: vi.fn().mockResolvedValue({ id: reporterId }) },
    gameSubmissionReport: { findFirst: find },
    safetyReport: { createMany: create },
  } as unknown as Transaction;
  await projectSafetyReport(tx, { source: 'game_submission', sourceKey, reporterId, subjectId });
  expect(find).toHaveBeenCalledWith({ where: { actionId: sourceKey, reporterId, guestSeatId: null, roundId: subjectId } });
  expect(create).not.toHaveBeenCalled();
});

it('projects a verified report and uses deduplicated reference-only evidence', async () => {
  const reporterId = randomUUIDv7();
  const subjectId = randomUUIDv7();
  const sourceKey = subjectId + ':' + reporterId;
  const createReport = vi.fn();
  const createEvidence = vi.fn();
  const tx = {
    user: { findUnique: vi.fn().mockResolvedValue({ id: reporterId }) },
    storyReport: { findUnique: vi.fn().mockResolvedValue({ reason: 'harassment' }) },
    safetyReport: { createMany: createReport, findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'report' }) },
    reportEvidence: { createMany: createEvidence },
  } as unknown as Transaction;
  await projectSafetyReport(tx, { source: 'story', sourceKey, reporterId, subjectId });
  expect(createReport).toHaveBeenCalledWith({
    data: [{ source: 'story', sourceKey, reporterId, guestSeatId: null, reason: 'harassment' }], skipDuplicates: true,
  });
  expect(createEvidence).toHaveBeenCalledWith({
    data: [{ reportId: 'report', subjectId }], skipDuplicates: true,
  });
});

it('ignores a story reference that does not match its reporter and subject', async () => {
  const reporterId = randomUUIDv7();
  const subjectId = randomUUIDv7();
  const save = vi.fn();
  const tx = {
    user: { findUnique: vi.fn().mockResolvedValue({ id: reporterId }) },
    safetyReport: { createMany: save },
  } as unknown as Transaction;
  await projectSafetyReport(tx, { source: 'story', sourceKey: 'wrong', reporterId, subjectId });
  expect(save).not.toHaveBeenCalled();
});

it('does not project reports when the reporter has been deleted', async () => {
  const save = vi.fn();
  const tx = {
    user: { findUnique: vi.fn().mockResolvedValue(null) },
    safetyReport: { createMany: save },
  } as unknown as Transaction;
  await projectSafetyReport(tx, {
    source: 'room', sourceKey: 'synthetic', reporterId: randomUUIDv7(), subjectId: randomUUIDv7(),
  });
  expect(save).not.toHaveBeenCalled();
});
