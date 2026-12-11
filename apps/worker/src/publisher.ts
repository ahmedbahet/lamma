import { events, ping } from '@lamma/event-contracts';
import type { database } from '@lamma/database';
type DB = ReturnType<typeof database>;
type Ping = ReturnType<typeof ping.parse>;
type Enqueue = (event: Ping) => Promise<unknown>;
export const options = {
  attempts: 4,
  backoff: { type: 'exponential', delay: 500 },
  removeOnComplete: 1000,
  removeOnFail: false,
} as const;

// A pending event remains recoverable from Postgres even after total queue loss.
export async function publishBatch(db: DB, enqueue: Enqueue, after?: string) {
  const rows = await db.outboxEvent.findMany({
    where: {
      publishedAt: null,
      eventType: events.foundationPing,
      ...(after ? { id: { gt: after } } : {}),
    },
    orderBy: { id: 'asc' },
    take: 50,
  });
  for (const {
    id,
    occurredAt,
    sequence,
    aggregateId,
    correlationId,
    eventType,
    schemaVersion,
    payload,
  } of rows) {
    await enqueue(
      ping.parse({
        aggregateId,
        correlationId,
        eventType,
        schemaVersion,
        payload,
        eventId: id,
        occurredAt: occurredAt.toISOString(),
        sequence: sequence ?? undefined,
      }),
    );
  }
  return rows.length === 50 ? rows.at(-1)?.id : undefined;
}
export async function deliver(db: DB, raw: unknown) {
  const event = ping.parse(raw);
  return db.$transaction(
    async (tx) => {
      const claim = await tx.outboxEvent.updateMany({
        where: {
          id: event.eventId,
          aggregateId: event.aggregateId,
          correlationId: event.correlationId,
          schemaVersion: 1,
          eventType: event.eventType,
          publishedAt: null,
        },
        data: { publishedAt: new Date() },
      });
      if (claim.count === 0) return false;
      await tx.exampleReceipt.create({ data: { eventId: event.eventId } });
      return true;
    },
    { timeout: 5000, maxWait: 2000 },
  );
}
