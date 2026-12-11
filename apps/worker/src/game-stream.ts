import {
  gameNotice,
  gameChannel,
  outgoingGameTypes,
  events,
  gameMetric,
} from '@lamma/event-contracts';
import type { database } from '@lamma/database';
import { Redis } from 'ioredis';
export function gameStream(db: ReturnType<typeof database>, url: string, aggregateId?: string) {
  const redis = new Redis(url, { maxRetriesPerRequest: 1 });
  async function publish() {
    const rows = await db.outboxEvent.findMany({
      where: {
        publishedAt: null,
        eventType: { in: [...outgoingGameTypes, events.gameMetric] },
        aggregateId,
      },
      orderBy: { id: 'asc' },
      take: 100,
    });
    for (const { id, occurredAt, publishedAt, ...fields } of rows) {
      if (publishedAt) continue;
      if (fields.eventType === events.gameMetric) {
        const { name } = gameMetric.parse(fields.payload);
        await db.$transaction([
          db.gameAnalytics.createMany({
            data: [{ eventId: id, name, roomId: fields.aggregateId, occurredAt }],
            skipDuplicates: true,
          }),
          db.outboxEvent.updateMany({
            where: { id, publishedAt: null },
            data: { publishedAt: new Date() },
          }),
        ]);
        continue;
      }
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
