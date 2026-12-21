import { expect, it, vi } from 'vitest';
import type { database } from '@lamma/database';
import { backfillSafetyReports } from './safety-backfill';
import { projectSafetyReport } from './safety-report';

vi.mock('./safety-report', () => ({ projectSafetyReport: vi.fn() }));

it('projects each historical reference in a transaction', async () => {
  const candidate = { source: 'story', sourceKey: 'synthetic', reporterId: 'reporter', guestSeatId: null, subjectId: 'story' };
  const tx = {};
  const db = {
    $queryRaw: vi.fn().mockResolvedValue([candidate]),
    $transaction: vi.fn(async (fn: (value: object) => Promise<void>) => fn(tx)),
  } as unknown as ReturnType<typeof database>;
  expect(await backfillSafetyReports(db)).toBe(1);
  expect(projectSafetyReport).toHaveBeenCalledWith(tx, { source: 'story', sourceKey: 'synthetic', reporterId: 'reporter', subjectId: 'story' });
});
