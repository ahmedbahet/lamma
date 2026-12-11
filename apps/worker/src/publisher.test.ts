import { expect, it, vi } from 'vitest';
import { deliver, publishBatch, options } from './publisher';
import { events } from '@lamma/event-contracts';
it('validates before claiming and reuses the durable event ID after a queue failure', async () => {
  const id = '01930123-4567-7890-8123-456789abcdef';
  const findMany = vi
    .fn()
    .mockResolvedValue([
      {
        id,
        occurredAt: new Date(),
        sequence: null,
        publishedAt: null,
        eventType: events.foundationPing,
        aggregateId: id,
        correlationId: id,
        schemaVersion: 1,
        payload: {},
      },
    ]);
  const db = { outboxEvent: { findMany } } as unknown as Parameters<typeof deliver>[0];
  await expect(deliver(db, {})).rejects.toThrow();
  const enqueue = vi.fn().mockRejectedValueOnce(Error('redis')).mockResolvedValueOnce(undefined);
  await expect(publishBatch(db, enqueue)).rejects.toThrow('redis');
  await publishBatch(db, enqueue);
  expect(enqueue.mock.calls.map(([e]) => e.eventId)).toEqual([id, id]);
  expect(options.attempts).toBe(4);
});
