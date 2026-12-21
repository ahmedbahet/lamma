import { expect, it, vi } from 'vitest';
import type { database } from '@lamma/database';
import { initialModerationPriority, intakeModerationCases } from './moderation-intake';

it.each([
  ['message', 'threats', 'SPECIALIST'],
  ['profile', 'suspected_underage', 'SPECIALIST'],
  ['room', 'harassment', 'LIVE'],
  ['story', 'harassment', 'STANDARD'],
  ['post', 'spam', 'LOW'],
  ['post', 'legacy free text', 'STANDARD'],
])('prioritizes %s reports categorized as %s', (source, reason, priority) => {
  expect(initialModerationPriority(source, reason)).toBe(priority);
});

it('uses report age for intake and skips a report removed before projection', async () => {
  const createdAt = new Date('2026-12-01T00:00:00Z');
  const createMany = vi.fn();
  const tx = {
    $queryRaw: vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'present' }]),
    moderationCase: { createMany },
  };
  const db = {
    safetyReport: { findMany: vi.fn().mockResolvedValue([
      { id: 'removed', source: 'story', reason: 'spam', createdAt },
      { id: 'present', source: 'room', reason: 'harassment', createdAt },
    ]) },
    $transaction: (run: (transaction: typeof tx) => Promise<void>) => run(tx),
  } as unknown as ReturnType<typeof database>;
  await intakeModerationCases(db);
  expect(createMany).toHaveBeenCalledExactlyOnceWith({
    data: [{ reportId: 'present', priority: 'LIVE', createdAt }],
    skipDuplicates: true,
  });
});
