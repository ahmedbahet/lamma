import type { Transaction } from '@lamma/database';
import { events, safetyReportSource } from '@lamma/event-contracts';

// Call after the surface authorizes access and saves its own report, in the same transaction.
export async function enqueueReport(tx: Transaction, input: {
  source: 'message' | 'story' | 'room' | 'post' | 'profile' | 'account' | 'photo';
  sourceKey: string; reporterId: string; subjectId: string;
}) {
  const payload = safetyReportSource.parse(input);
  await tx.outboxEvent.create({ data: {
    eventType: events.safetyReportSubmitted, schemaVersion: 1,
    aggregateId: payload.reporterId, correlationId: payload.subjectId, payload,
  } });
}

export async function directReport(tx: Transaction, input: {
  source: 'profile' | 'account' | 'photo'; reporterId: string; subjectId: string;
  requestId: string; reason: string;
}) {
  await tx.directSafetyReport.createMany({ data: [input], skipDuplicates: true });
  const report = await tx.directSafetyReport.findUniqueOrThrow({
    where: { reporterId_requestId: { reporterId: input.reporterId, requestId: input.requestId } },
  });
  if (report.source !== input.source || report.subjectId !== input.subjectId || report.reason !== input.reason)
    throw Error('CONFLICT');
  await enqueueReport(tx, {
    source: input.source, sourceKey: report.id, reporterId: input.reporterId, subjectId: input.subjectId,
  });
  return { ok: true } as const;
}
