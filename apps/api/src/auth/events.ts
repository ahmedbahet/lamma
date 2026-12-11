import { randomUUIDv7 } from 'node:crypto';
import { events, eventEnvelope } from '@lamma/event-contracts';
import type { Session, Transaction } from '@lamma/database';
export async function recordLogin(tx: Transaction, session: Session) {
  const aggregateId = session.userId!;
  const event = eventEnvelope.parse({
    eventId: randomUUIDv7(),
    eventType: events.newLogin,
    schemaVersion: 1,
    correlationId: randomUUIDv7(),
    aggregateId,
    occurredAt: session.createdAt.toISOString(),
    payload: {},
  });
  await tx.securityEvent.create({
    data: {
      userId: aggregateId,
      action: 'login',
      subjectHash: session.deviceHash,
      deviceHash: session.deviceHash,
    },
  });
  await tx.outboxEvent.create({
    data: {
      id: event.eventId,
      aggregateId,
      correlationId: event.correlationId,
      eventType: event.eventType,
      schemaVersion: event.schemaVersion,
      occurredAt: session.createdAt,
      payload: {},
    },
  });
}
