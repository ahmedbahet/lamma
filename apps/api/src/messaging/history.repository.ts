import type { Transaction } from '@lamma/database';
import { normalizeArabic } from '@lamma/localization';
import { decryptText, messageKey } from './cipher';
import { context, type ChatContext } from './messaging.policy';
import { commitMessage } from './messaging.repository';

export function visibleHistory(
  { conversation, member, blocked }: ChatContext,
  userId: string,
  before?: number,
) {
  return {
    conversationId: conversation.id,
    sequence: { gte: member.joinedSequence, lt: before },
    deletedAt: null,
    senderId: { notIn: [...blocked] },
    sender: { state: { notIn: ['DELETION_PENDING' as const, 'DELETED' as const] } },
    receipts: { none: { userId, hiddenAt: { not: null } } },
  };
}

export async function searchHistory(
  tx: Transaction,
  userId: string,
  chatId: string,
  { query, before }: { query: string; before?: number },
) {
  const chat = await context(tx, userId, chatId, true);
  if (chat.conversation.request?.status === 'PENDING') throw Error('DENIED');
  const term = normalizeArabic(query);
  if (!term) throw Error('INVALID_INPUT');
  const limit = 50;
  const rows = await tx.message.findMany({
    where: visibleHistory(chat, userId, before),
    orderBy: { sequence: 'desc' },
    take: limit + 1,
    select: {
      id: true,
      sequence: true,
      createdAt: true,
      ciphertext: true,
      conversationId: true,
      senderId: true,
      clientId: true,
    },
  });
  const window = rows.slice(0, limit);
  let key: Buffer | undefined;
  const content = window.map((row) => ({
    id: row.id,
    text: row.ciphertext ? decryptText((key ??= messageKey()), row, row.ciphertext) : '',
    createdAt: row.createdAt.toISOString(),
  }));
  if (!content.length) return { items: [], nextBefore: null };
  // Match only this authorized batch. The ciphertext at rest has no searchable plaintext index.
  const candidates = JSON.stringify(
    content.map((row) => ({ id: row.id, terms: normalizeArabic(row.text) })),
  );
  const matches = await tx.$queryRaw<{ id: string }[]>`
    SELECT candidate.id
    FROM jsonb_to_recordset(${candidates}::jsonb) AS candidate(id text, terms text)
    WHERE to_tsvector('simple', candidate.terms) @@ plainto_tsquery('simple', ${term})
  `;
  const found = new Set(matches.map(({ id }) => id));
  return {
    items: content.filter(({ id }) => found.has(id)),
    nextBefore: rows.length > limit ? window.at(-1)!.sequence : null,
  };
}

export async function forwardFromHistory(
  tx: Transaction,
  userId: string,
  chatId: string,
  messageId: string,
  { clientId, destinationId }: { clientId: string; destinationId: string },
) {
  if (chatId === destinationId) throw Error('INVALID_INPUT');
  const ordered = [chatId, destinationId].sort();
  const first = await context(tx, userId, ordered[0]!, true);
  const second = await context(tx, userId, ordered[1]!, true);
  const [source, target] = first.conversation.id === chatId ? [first, second] : [second, first];
  if ([source, target].some(({ conversation }) => conversation.request?.status === 'PENDING'))
    throw Error('DENIED');
  const row = await tx.message.findFirst({
    where: {
      ...visibleHistory(source, userId),
      id: messageId,
      senderId: userId,
      interactiveKind: null,
      attachment: null,
    },
  });
  if (!row?.ciphertext) throw Error('NOT_FOUND');
  const text = decryptText(messageKey(), row, row.ciphertext);
  if (!text) throw Error('NOT_FOUND');
  return commitMessage(tx, userId, { clientId, text }, target, true);
}
