import { gameNotice, gameChannel, outgoingGameTypes } from '@lamma/event-contracts';
import type { database } from '@lamma/database';
import { Redis } from 'ioredis';
export function gameStream(db: ReturnType<typeof database>, url: string, aggregateId?: string) {
  const redis = new Redis(url, { maxRetriesPerRequest: 1 });
  async function publish() {
    const rows = await db.outboxEvent.findMany({
      where: { publishedAt: null, eventType: { in: [...outgoingGameTypes] }, aggregateId },
      orderBy: { id: 'asc' },
      take: 100,
    });
    for (const { id, occurredAt, publishedAt, ...fields } of rows) {
      if (publishedAt) continue;
      const message = gameNotice.parse({
        ...fields,
        sequence: fields.sequence ?? undefined,
        eventId: id,
        occurredAt: occurredAt.toISOString(),
      });
      await redis.publish(gameChannel, JSON.stringify(message));
      await db.outboxEvent.updateMany({
        where: { id, publishedAt: null },
        data: { publishedAt: new Date() },
      });
    }
  }
  let pending: Promise<void> | undefined;
  const poll = () =>
    (pending ??= publish().finally(() => {
      pending = undefined;
    }));
  const timer = setInterval(
    () => void poll().catch(() => console.error('Game event delivery unavailable')),
    200,
  );
  return {
    poll,
    async close() {
      clearInterval(timer);
      await pending?.catch(() => {});
      redis.disconnect();
    },
  };
}
