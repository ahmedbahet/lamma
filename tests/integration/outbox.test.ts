import { it, expect } from 'vitest';
import { database } from '../../packages/database/src';
import { events } from '../../packages/event-contracts/src';
import { startWorker } from '../../apps/worker/src/queue';
import { deliver, publishBatch } from '../../apps/worker/src/publisher';
import { existsSync } from 'node:fs';
if (existsSync('.env')) process.loadEnvFile('.env');

it('recovers an unacknowledged commit and concurrent deliveries exactly once', async () => {
  const db = database();
  const url = process.env.REDIS_QUEUE_URL;
  if (!url) throw Error('REDIS_QUEUE_URL required');
  const row = await db.outboxEvent.create({
    data: {
      aggregateId: '01930123-4567-7890-8123-456789abcdef',
      correlationId: '01930123-4567-7890-8123-456789abcdef',
      eventType: events.foundationPing,
      schemaVersion: 1,
      payload: {},
    },
  });
  let attempts = 0;
  const runtime = startWorker(db, url, 'test-' + row.id, async (client, event) => {
    attempts++;
    const applied = await deliver(client, event);
    if (attempts === 1) throw Error('lost acknowledgement');
    return applied;
  });
  try {
    await Promise.all([
      runtime.poll(),
      publishBatch(db, (e) => runtime.queue.add(e.eventType, e, { jobId: e.eventId, attempts: 4 })),
    ]);
    await expect
      .poll(async () => (await runtime.queue.getJob(row.id))?.getState(), { timeout: 15000 })
      .toBe('completed');
    expect(attempts).toBe(2);
    const job = await runtime.queue.getJob(row.id);
    expect(await Promise.all([deliver(db, job?.data), deliver(db, job?.data)])).toEqual([
      false,
      false,
    ]);
    expect(await db.exampleReceipt.count({ where: { eventId: row.id } })).toBe(1);
    expect(
      (await db.outboxEvent.findUniqueOrThrow({ where: { id: row.id } })).publishedAt,
    ).toBeTruthy();
    await job?.remove();
  } finally {
    await runtime.close();
    await db.exampleReceipt.deleteMany({ where: { eventId: row.id } });
    await db.outboxEvent.deleteMany({ where: { id: row.id } });
    await db.$disconnect();
  }
}, 30000);
