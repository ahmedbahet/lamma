import { randomUUIDv7 } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import type { Transaction } from '@lamma/database';
import { projectSafetyReport } from './safety-report';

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
  expect(find).toHaveBeenCalledWith({ where: { actionId: sourceKey, reporterId, roundId: subjectId } });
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
    data: [{ source: 'story', sourceKey, reporterId, reason: 'harassment' }], skipDuplicates: true,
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
