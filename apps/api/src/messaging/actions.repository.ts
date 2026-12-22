import type { Transaction } from '@lamma/database';
import { canManageConversation, ownsResource } from '@lamma/permissions';
import type { ChatPreferenceIntent, ChatReceipt, MessageIntent } from '@lamma/validation';
import { encryptText, messageKey } from './cipher';
import { chatChanged } from './events';
import { blockers, context } from './messaging.policy';
import { getInteractionSettings } from '../settings/interaction-settings.repository';

const ok = { ok: true } as const;
const editWindow = 15 * 60000;

async function tombstoneMessage(tx: Transaction, conversationId: string, messageId: string, now: Date) {
  const changed = await tx.message.updateMany({
    where: { id: messageId, conversationId, deletedAt: null },
    data: {
      ciphertext: null, interactiveKind: null, interactiveTargetId: null,
      deletedAt: now, pinnedAt: null,
    },
  });
  if (changed.count) await tx.messageReaction.deleteMany({ where: { conversationId, messageId } });
  return changed.count > 0;
}

export async function removeModeratedMessage(tx: Transaction, id: string, now: Date) {
  const message = await tx.message.findUnique({ where: { id }, select: { conversationId: true, senderId: true } });
  if (!message) return;
  const { conversationId, senderId } = message;
  await tx.$queryRaw`SELECT id FROM conversations WHERE id = ${conversationId}::uuid FOR UPDATE`;
  if (await tombstoneMessage(tx, conversationId, id, now))
    await chatChanged(tx, conversationId, senderId, await blockers(tx, senderId));
}

export async function changeMessage(
  tx: Transaction,
  userId: string,
  conversationId: string,
  messageId: string,
  input: MessageIntent,
) {
  const { conversation, member, blocked } = await context(tx, userId, conversationId, true);
  if (conversation.request?.status === 'PENDING' && input.action !== 'hide') throw Error('DENIED');
  const message = await tx.message.findFirst({
    where: {
      conversationId,
      id: messageId,
      sequence: { gte: member.joinedSequence },
      senderId: { notIn: [...blocked] },
    },
    include: { receipts: { where: { userId }, select: { hiddenAt: true } } },
  });
  if (!message) throw Error('NOT_FOUND');
  const identity = { conversationId, userId, messageId };
  const whereReceipt = { conversationId_messageId_userId: identity };
  const now = new Date();
  if (input.action === 'hide') {
    if (message.receipts[0]?.hiddenAt) return ok;
    await tx.messageReceipt.upsert({
      where: whereReceipt,
      create: { ...identity, hiddenAt: now },
      update: { hiddenAt: now },
    });
    await chatChanged(tx, conversationId, userId, blocked, undefined, userId);
    return ok;
  }
  if (message.receipts[0]?.hiddenAt) throw Error('NOT_FOUND');
  const authored = ownsResource(userId, message.senderId);
  if (message.deletedAt) {
    if (input.action === 'delete' && authored) return ok;
    throw Error('NOT_FOUND');
  }
  if (input.action === 'edit') {
    if (
      !authored ||
      message.interactiveKind === 'virtualGift' ||
      +now - +message.createdAt >= editWindow
    )
      throw Error('DENIED');
    await tx.message.update({
      where: { id: messageId },
      data: { ciphertext: encryptText(messageKey(), message, input.text), editedAt: now },
    });
  } else if (input.action === 'delete') {
    if (!authored) throw Error('DENIED');
    await tombstoneMessage(tx, conversationId, messageId, now);
  } else if (input.action === 'pin') {
    if (conversation.kind === 'GROUP' && !canManageConversation(member.user, member))
      throw Error('DENIED');
    await tx.message.update({
      where: { id: messageId },
      data: { pinnedAt: input.pinned ? now : null },
    });
  } else if (input.emoji) {
    await tx.messageReaction.upsert({
      where: whereReceipt,
      create: { ...identity, emoji: input.emoji },
      update: { emoji: input.emoji },
    });
  } else {
    await tx.messageReaction.deleteMany({ where: identity });
  }
  await chatChanged(tx, conversationId, userId, blocked);
  return ok;
}

export async function preferences(
  tx: Transaction,
  userId: string,
  id: string,
  input: ChatPreferenceIntent,
) {
  const { blocked } = await context(tx, userId, id, true);
  const identity = { conversationId: id, userId };
  const timed =
    input.mute && !['off', 'forever'].includes(input.mute) ? new Date(input.mute) : null;
  if (timed && +timed <= Date.now()) throw Error('INVALID_INPUT');
  const data = {
    archived: input.archived,
    shareReads: input.shareReads,
    ...(input.mute ? { muted: input.mute === 'forever', mutedUntil: timed } : {}),
  };
  await tx.conversationPreference.upsert({
    where: { conversationId_userId: identity },
    create: { ...identity, ...data },
    update: data,
  });
  if (input.shareReads === false) {
    await tx.conversationRead.updateMany({ where: identity, data: { sharedSequence: null } });
  }
  await chatChanged(
    tx,
    id,
    userId,
    blocked,
    undefined,
    input.shareReads === false ? undefined : userId,
  );
  return ok;
}

export async function acknowledge(
  tx: Transaction,
  userId: string,
  id: string,
  { messageIds, through }: ChatReceipt,
) {
  const { conversation, member, blocked } = await context(tx, userId, id, true);
  if (conversation.request?.status === 'PENDING') throw Error('DENIED');
  const visible = messageIds.length
    ? await tx.message.findMany({
        where: {
          conversationId: id,
          id: { in: messageIds },
          sequence: { gte: member.joinedSequence },
          senderId: { notIn: [userId, ...blocked] },
          receipts: { none: { userId, hiddenAt: { not: null } } },
        },
        select: { id: true },
      })
    : [];
  const identity = { conversationId: id, userId };
  const receipts = visible.length
    ? await tx.messageReceipt.createMany({
        data: visible.map((message) => ({
          ...identity,
          messageId: message.id,
          deliveredAt: new Date(),
        })),
        skipDuplicates: true,
      })
    : null;
  let shared = false;
  if (through !== undefined) {
    if (through >= conversation.nextSequence || through < member.joinedSequence)
      throw Error('INVALID_INPUT');
    const where = { conversationId_userId: identity };
    const previous = await tx.conversationRead.findUnique({ where });
    const sequence = Math.max(through, previous?.sequence ?? 0);
    const sharedSequence = member.preference?.shareReads && (await getInteractionSettings(tx, userId)).shareReadReceipts
      ? Math.max(through, previous?.sharedSequence ?? 0)
      : null;
    shared = sharedSequence !== null && sharedSequence !== previous?.sharedSequence;
    if (!previous || previous.sequence !== sequence || previous.sharedSequence !== sharedSequence) {
      await tx.conversationRead.upsert({
        where,
        create: { ...identity, sequence, sharedSequence },
        update: { sequence, sharedSequence },
      });
    }
  }
  if (shared || receipts?.count) await chatChanged(tx, id, userId, blocked);
  return { ...ok, delivered: receipts?.count ?? 0 };
}
