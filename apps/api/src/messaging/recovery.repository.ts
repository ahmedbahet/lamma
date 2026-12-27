import { channel } from 'node:diagnostics_channel';
import type { Transaction } from '@lamma/database';
import {
  chatEmoji,
  cosmeticCode,
  interactiveMessage,
  type MessagePageQuery,
  type MessageView,
} from '@lamma/validation';
import { decryptText, messageKey } from './cipher';
import { context } from './messaging.policy';

export async function recoverMessages(
  tx: Transaction,
  userId: string,
  conversationId: string,
  { after, before, limit }: MessagePageQuery,
  scope: 'social' | 'dating' = 'social',
) {
  const { member, conversation, blocked } = await context(tx, userId, conversationId, true, scope);
  const ascending = after !== undefined;
  const floor = member.joinedSequence;
  const head = conversation.nextSequence - 1;
  const since = Math.max(floor - 1, Math.min(after ?? 0, head));
  const visibility = {
    where: { userId, hiddenAt: { not: null } },
    select: { userId: true },
  } as const;
  const audience = await tx.conversationMember.findMany({
    where: { conversationId, removedAt: null, userId: { notIn: [...blocked] } },
    select: {
      userId: true, joinedSequence: true, read: true, preference: true,
      user: { select: { interactionSettings: { select: { shareReadReceipts: true } } } },
    },
  });
  const eligible = new Map(audience.map((candidate) => [candidate.userId, candidate]));
  const rows = await tx.message.findMany({
    where: {
      conversationId,
      sequence: { gte: floor, gt: ascending ? since : undefined, lt: before },
      sender: { state: { notIn: ['DELETION_PENDING', 'DELETED'] } },
    },
    take: limit + 1,
    orderBy: { sequence: ascending ? 'asc' : 'desc' },
    include: {
      gift: { select: { product: { select: { code: true } } } },
      attachment: {
        select: {
          asset: { select: { id: true, video: true, voice: true, waveform: true, state: true } },
        },
      },
      sender: { select: { profile: { select: { displayName: true } } } },
      receipts: {
        where: {
          OR: [
            visibility.where,
            { deliveredAt: { not: null }, userId: { in: [...eligible.keys()] } },
          ],
        },
        select: { userId: true, hiddenAt: true, deliveredAt: true },
      },
      replyTo: { select: {
        id: true, sequence: true, senderId: true, receipts: visibility,
        sender: { select: { state: true } },
      } },
      reactions: {
        where: { userId: { in: [...eligible.keys()] } },
        select: { userId: true, emoji: true },
      },
    },
  });
  const window = rows.slice(0, limit);
  if (!ascending) window.reverse();
  // Count discontinuities within the queried page, before per-viewer visibility filters.
  // Sender removals can cause gaps, so this is not a count of lost messages.
  if (scope === 'social' && window.some((row, i) => i > 0 && row.sequence > window[i - 1]!.sequence + 1))
    channel('lamma.business').publish('recovery_gap');
  const inView = (row: { sequence: number; senderId: string }) =>
    row.sequence >= floor && !blocked.has(row.senderId);
  let key: Buffer | undefined;
  const items: MessageView[] = window
    .filter((row) => inView(row) && !row.receipts.some((r) => r.userId === userId && r.hiddenAt))
    .map((row) => {
      const own = row.senderId === userId;
      const recipients = audience.filter(
        (peer) => peer.userId !== userId && peer.joinedSequence <= row.sequence,
      );
      const counts = new Map<string, { count: number; mine: boolean }>();
      for (const reaction of row.reactions) {
        const reactor = eligible.get(reaction.userId);
        if (!reactor || reactor.joinedSequence > row.sequence) continue;
        const prior = counts.get(reaction.emoji);
        counts.set(reaction.emoji, {
          count: (prior?.count ?? 0) + 1,
          mine: !!prior?.mine || reaction.userId === userId,
        });
      }
      return {
        id: row.id,
        sequence: row.sequence,
        senderId: row.senderId,
        senderName: row.sender.profile?.displayName ?? '',
        clientId: own ? row.clientId : null,
        forwarded: row.forwarded && !row.deletedAt ? true : undefined,
        text: row.ciphertext ? decryptText((key ??= messageKey()), row, row.ciphertext) : null,
        interactive: row.interactiveKind
          ? interactiveMessage.parse(row.interactiveKind)
          : undefined,
        ...(row.interactiveKind === 'virtualGift' && row.gift
          ? { gift: { code: cosmeticCode.parse(row.gift.product.code) } }
          : {}),
        attachment:
          !row.deletedAt && row.attachment?.asset.state === 'READY'
            ? {
                id: row.attachment.asset.id,
                video: row.attachment.asset.video,
                ...(row.attachment.asset.voice ? { waveform: row.attachment.asset.waveform } : {}),
              }
            : undefined,
        replyToId:
          row.replyTo && inView(row.replyTo) && !row.replyTo.receipts.length &&
          row.replyTo.sender.state !== 'DELETION_PENDING' && row.replyTo.sender.state !== 'DELETED'
            ? row.replyTo.id
            : null,
        createdAt: row.createdAt.toISOString(),
        editedAt: row.editedAt?.toISOString() ?? null,
        deleted: !!row.deletedAt,
        pinned: !!row.pinnedAt,
        reactions: [...counts].map(([emoji, value]) => ({
          emoji: chatEmoji.parse(emoji),
          ...value,
        })),
        deliveredTo: own
          ? row.receipts.filter(
              (receipt) =>
                receipt.deliveredAt && recipients.some((peer) => peer.userId === receipt.userId),
            ).length
          : null,
        readBy: own
          ? recipients.filter(
              (peer) =>
                peer.preference?.shareReads && peer.user.interactionSettings?.shareReadReceipts !== false &&
                (peer.read?.sharedSequence ?? 0) >= row.sequence,
            ).length
          : null,
      };
    });
  return {
    items,
    // Advance across filtered messages so an empty visible page cannot stall recovery.
    cursor: window.at(-1)?.sequence ?? (ascending ? since : Math.min(before ?? head, head)),
    earlierCursor: !ascending && rows.length > limit ? window[0]!.sequence : null,
    hasMore: ascending && rows.length > limit,
  };
}
