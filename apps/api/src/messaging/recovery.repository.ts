import type { Transaction } from '@lamma/database';
import type { MessagePageQuery } from '@lamma/validation';
import { decryptText, messageKey } from './cipher';
import { context } from './messaging.policy';

export async function recoverMessages(
  tx: Transaction,
  userId: string,
  conversationId: string,
  { after, before, limit }: MessagePageQuery,
) {
  const { member, conversation, blocked } = await context(tx, userId, conversationId, true);
  const ascending = after !== undefined;
  const floor = member.joinedSequence;
  const head = conversation.nextSequence - 1;
  const since = Math.max(floor - 1, Math.min(after ?? 0, head));
  const visibility = {
    where: { userId, hiddenAt: { not: null } },
    select: { userId: true },
  } as const;
  const rows = await tx.message.findMany({
    where: {
      conversationId,
      sequence: { gte: floor, gt: ascending ? since : undefined, lt: before },
    },
    take: limit + 1,
    orderBy: { sequence: ascending ? 'asc' : 'desc' },
    include: {
      sender: { select: { profile: { select: { displayName: true } } } },
      receipts: visibility,
      replyTo: { select: { id: true, sequence: true, senderId: true, receipts: visibility } },
    },
  });
  const window = rows.slice(0, limit);
  if (!ascending) window.reverse();
  const isVisible = (row: { sequence: number; senderId: string; receipts: unknown[] }) =>
    row.sequence >= floor && !blocked.has(row.senderId) && row.receipts.length === 0;
  const items = window.filter(isVisible).map((row) => ({
    id: row.id,
    sequence: row.sequence,
    senderId: row.senderId,
    senderName: row.sender.profile?.displayName ?? '',
    clientId: row.senderId === userId ? row.clientId : null,
    text: row.ciphertext ? decryptText(messageKey(), row, row.ciphertext) : null,
    replyToId: row.replyTo && isVisible(row.replyTo) ? row.replyTo.id : null,
    createdAt: row.createdAt.toISOString(),
    editedAt: row.editedAt?.toISOString() ?? null,
    deleted: !!row.deletedAt,
    pinned: !!row.pinnedAt,
  }));
  return {
    items,
    // Advance across filtered messages so an empty visible page cannot stall recovery.
    cursor: window.at(-1)?.sequence ?? (ascending ? since : Math.min(before ?? head, head)),
    earlierCursor: !ascending && rows.length > limit ? window[0]!.sequence : null,
    hasMore: ascending && rows.length > limit,
  };
}
