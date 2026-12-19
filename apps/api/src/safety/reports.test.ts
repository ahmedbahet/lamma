import { randomUUIDv7 } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import type { Transaction } from '@lamma/database';
import { enqueueReport } from './reports.repository';

it('queues only identifiers for a report', async () => {
  const create = vi.fn();
  const tx = { outboxEvent: { create } } as unknown as Transaction;
  const input = {
    source: 'message' as const, sourceKey: randomUUIDv7(), reporterId: randomUUIDv7(),
    subjectId: randomUUIDv7(),
  };
  await enqueueReport(tx, input);
  expect(create).toHaveBeenCalledWith({ data: expect.objectContaining({ payload: input }) });
});
