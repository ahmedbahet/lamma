import type { Transaction } from '@lamma/database';
import type { MessageSend } from '@lamma/validation';
import { encryptText, messageKey } from './cipher';
import { chatChanged } from './events';
import { context, type ChatContext } from './messaging.policy';

export async function sendMessage(
  tx: Transaction,
  userId: string,
  conversationId: string,
  input: MessageSend,
) {
  return commitMessage(tx, userId, input, await context(tx, userId, conversationId, true));
}

export async function commitMessage(
  tx: Transaction,
  senderId: string,
  input: MessageSend,
  { member, conversation, blocked }: ChatContext,
) {
  const conversationId = conversation.id;
  const identity = { conversationId, senderId, clientId: input.clientId };
  const select = { id: true, sequence: true, clientId: true } as const;
  const duplicate = await tx.message.findUnique({
    where: { conversationId_senderId_clientId: identity },
    select,
  });
  if (duplicate) return duplicate;
  const request = conversation.request;
  if (
    request?.status === 'PENDING' &&
    (request.senderId !== senderId ||
      conversation.nextSequence !== 1 ||
      input.text.length > 500 ||
      input.replyToId)
  )
    throw Error('DENIED');
  if (input.replyToId) {
    const reply = await tx.message.findFirst({
      where: {
        id: input.replyToId,
        conversationId,
        deletedAt: null,
        sequence: { gte: member.joinedSequence },
        senderId: { notIn: [...blocked] },
        receipts: { none: { userId: senderId, hiddenAt: { not: null } } },
      },
      select: { id: true },
    });
    if (!reply) throw Error('NOT_FOUND');
  }
  const ack = await tx.message.create({
    data: {
      ...identity,
      sequence: conversation.nextSequence,
      ciphertext: encryptText(messageKey(), identity, input.text),
      replyToId: input.replyToId,
    },
    select,
  });
  await tx.conversation.update({
    where: { id: conversationId },
    data: { nextSequence: { increment: 1 } },
  });
  await chatChanged(tx, conversationId, senderId, blocked, ack);
  return ack;
}
