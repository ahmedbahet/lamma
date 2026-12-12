import type { Transaction } from '@lamma/database';
import type { MessageRequestIntent } from '@lamma/validation';
import { block } from '../friendships/friendships.repository';
import { chatChanged } from './events';
import { context } from './messaging.policy';

export async function respondToRequest(
  tx: Transaction,
  userId: string,
  id: string,
  { action }: MessageRequestIntent,
) {
  const { conversation, blocked } = await context(tx, userId, id, true);
  const request = conversation.request;
  if (!request || request.recipientId !== userId) throw Error('NOT_FOUND');
  if (request.status === 'ACCEPTED' && action === 'accept') return { ok: true as const };
  if (request.status !== 'PENDING') throw Error('NOT_FOUND');
  if (action === 'block') {
    await block(tx, userId, request.senderId);
    blocked.add(request.senderId);
  }
  if (action === 'report') {
    await tx.auditLog.create({
      data: { actorId: userId, action: 'chat.request.reported', resourceId: id },
    });
  }
  const status = action === 'accept' ? 'ACCEPTED' : action === 'report' ? 'REPORTED' : 'DECLINED';
  await tx.messageRequest.update({
    where: { conversationId: id },
    data: { status, resolvedAt: new Date() },
  });
  await chatChanged(tx, id, userId, blocked);
  return { ok: true as const };
}
