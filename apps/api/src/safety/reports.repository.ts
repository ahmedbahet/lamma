import type { Transaction } from '@lamma/database';
import { events, safetyReportSource } from '@lamma/event-contracts';

// Call after the surface authorizes access and saves its own report, in the same transaction.
export async function enqueueReport(tx: Transaction, input: {
  source: 'message' | 'story' | 'room' | 'post';
  sourceKey: string; reporterId: string; subjectId: string;
}) {
  const payload = safetyReportSource.parse(input);
  await tx.outboxEvent.create({ data: {
    eventType: events.safetyReportSubmitted, schemaVersion: 1,
    aggregateId: payload.reporterId, correlationId: payload.subjectId, payload,
  } });
}
