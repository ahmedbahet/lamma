import type { Transaction } from '@lamma/database';
import type { MessageSend } from '@lamma/validation';
import { encryptText, messageKey } from './cipher';
import { chatChanged } from './events';
import { context, type ChatContext } from './messaging.policy';
import { chatInviteForRoom, enterFromChat } from '../games/games.repository';

export async function sendMessage(
  tx: Transaction,
  userId: string,
  conversationId: string,
  input: MessageSend,
  scope: 'social' | 'dating' = 'social',
) {
  return commitMessage(tx, userId, input, await context(tx, userId, conversationId, true, scope));
}

export async function commitMessage(
  tx: Transaction,
  senderId: string,
  input: MessageSend,
  { member, conversation, blocked }: ChatContext,
  forwarded = false,
  interaction?: { kind: 'storyReply'; id: string } | { kind: 'virtualGift' },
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
      (input.text?.length ?? 0) > 500 ||
      input.attachmentId ||
      input.inviteRoomId ||
      forwarded ||
      interaction ||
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
  let invitationId: string | undefined;
  if (input.inviteRoomId) {
    const recipients = await tx.conversationMember.findMany({
      where: { conversationId, removedAt: null, userId: { not: senderId } },
      select: { userId: true },
    });
    invitationId = (
      await chatInviteForRoom(
        tx,
        senderId,
        input.inviteRoomId,
        recipients.map(({ userId }) => userId),
      )
    ).id;
  }
  if (input.attachmentId) {
    // Serialize sending with retirement of abandoned uploads.
    await tx.$queryRaw`SELECT id FROM media_assets WHERE id=${input.attachmentId}::uuid FOR UPDATE`;
    const asset = await tx.mediaAsset.findFirst({
      where: {
        id: input.attachmentId,
        ownerId: senderId,
        chatId: conversationId,
        chatOnly: true,
        state: 'READY',
        attachment: null,
      },
      select: { id: true },
    });
    if (!asset) throw Error('NOT_FOUND');
  }
  const ack = await tx.message.create({
    data: {
      ...identity,
      sequence: conversation.nextSequence,
      ciphertext: encryptText(messageKey(), identity, input.text ?? ''),
      attachment: input.attachmentId ? { create: { assetId: input.attachmentId } } : undefined,
      interactiveKind: invitationId ? 'gameInvitation' : interaction?.kind,
      interactiveTargetId:
        invitationId ?? (interaction?.kind === 'storyReply' ? interaction.id : undefined),
      forwarded,
      replyToId: input.replyToId,
    },
    select,
  });
  await tx.conversation.update({
    where: { id: conversationId },
    data: { nextSequence: { increment: 1 } },
  });
  if (conversation.kind !== 'DATING') await chatChanged(tx, conversationId, senderId, blocked, ack);
  return ack;
}

export async function joinChatInvitation(
  tx: Transaction,
  userId: string,
  conversationId: string,
  messageId: string,
) {
  const { member, blocked } = await context(tx, userId, conversationId, true);
  const message = await tx.message.findFirst({
    where: {
      id: messageId,
      conversationId,
      interactiveKind: 'gameInvitation',
      deletedAt: null,
      sequence: { gte: member.joinedSequence },
      senderId: { notIn: [...blocked] },
      receipts: { none: { userId, hiddenAt: { not: null } } },
    },
    select: { interactiveTargetId: true },
  });
  if (!message?.interactiveTargetId) throw Error('NOT_FOUND');
  return enterFromChat(tx, userId, message.interactiveTargetId);
}
