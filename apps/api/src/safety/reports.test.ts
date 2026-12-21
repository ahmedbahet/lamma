import { randomUUIDv7 } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import type { Transaction } from '@lamma/database';
import { directReport, enqueueReport } from './reports.repository';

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

it('rejects reuse of a request id for a different subject without enqueueing', async () => {
  const create = vi.fn();
  const input = {
    source: 'profile' as const, requestId: randomUUIDv7(), reporterId: randomUUIDv7(),
    subjectId: randomUUIDv7(), reason: 'spam',
  };
  const tx = {
    directSafetyReport: {
      createMany: vi.fn(),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ ...input, subjectId: randomUUIDv7() }),
    },
    outboxEvent: { create },
  } as unknown as Transaction;
  await expect(directReport(tx, input)).rejects.toThrow('CONFLICT');
  expect(create).not.toHaveBeenCalled();
});
