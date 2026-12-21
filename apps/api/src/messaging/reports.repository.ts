import type { Transaction } from '@lamma/database';
import type { MessageReportInput } from '@lamma/validation';
import { visibleHistory } from './history.repository';
import { context } from './messaging.policy';
import { enqueueReport } from '../safety/reports.repository';

export async function reportMessage(
  tx: Transaction,
  reporterId: string,
  chatId: string,
  messageId: string,
  input: MessageReportInput,
  scope: 'social' | 'dating' = 'social',
) {
  const chat = await context(tx, reporterId, chatId, true, scope);
  const visible = visibleHistory(chat, reporterId);
  const message = await tx.message.findFirst({
    where: { ...visible, id: messageId, senderId: { ...visible.senderId, not: reporterId } },
    select: { id: true },
  });
  if (!message) throw Error('NOT_FOUND');
  const report = await tx.messageReport.upsert({
    where: { reporterId_messageId: { reporterId, messageId } },
    create: { reporterId, messageId, reason: input.reason },
    update: {},
  });
  await enqueueReport(tx, {
    source: 'message', sourceKey: report.id, reporterId, subjectId: messageId,
  });
  return { ok: true } as const;
}
