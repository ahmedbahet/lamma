import type { Transaction } from '@lamma/database';
import { ownsResource } from '@lamma/permissions';
import { postContext } from '../communities/communities.repository';
import type { DatingService } from '../dating/dating.service';
import { issue } from '../media/delivery.service';
import { canRead } from '../media/media.repository';
import { decryptText, messageKey } from '../messaging/cipher';
import { visibleHistory } from '../messaging/history.repository';
import { context } from '../messaging/messaging.policy';
import { readStory } from '../stories/stories.repository';
import { myDataExport } from './privacy-rights.repository';

// Inaccessible objects are omitted. Infrastructure or integrity failures abort the download.
async function eligible<T>(read: () => Promise<T>) {
  try {
    return await read();
  } catch (error) {
    if (error instanceof Error && ['NOT_FOUND', 'DENIED'].includes(error.message)) return;
    throw error;
  }
}

export async function downloadShared(
  tx: Transaction, userId: string, sessionId: string, secret: string, dating: DatingService,
) {
  if (process.env.NODE_ENV === 'production') throw Error('DENIED');
  const grant = await myDataExport(tx, userId, sessionId);
  if (!grant?.snapshot) throw Error('DENIED');
  const expiresAt = Date.parse(grant.expiresAt);
  async function attachment(id: string, chatId: string | null) {
    const asset = await tx.mediaAsset.findFirst({
      where: { id, state: 'READY', chatId, chatOnly: !!chatId, storyOnly: false, purgedAt: null },
      select: { ownerId: true, video: true, voice: true },
    });
    if (!asset || !ownsResource(userId, asset.ownerId)) return;
    const variant = asset.video ? 'video' : asset.voice ? 'voice' : 'display';
    return eligible(async () => {
      await canRead(tx, userId, id, variant);
      return issue(secret, userId, id, variant, Date.now(), expiresAt);
    });
  }

  const messages = [], posts = [], reactions = [];
  let conversation = 0;
  let key: Buffer | undefined;
  const memberships = await tx.conversationMember.findMany({
    where: { userId, removedAt: null },
    select: { conversationId: true, conversation: { select: { kind: true, datingMatchId: true } } },
    orderBy: { conversationId: 'asc' },
  });
  for (const { conversationId, conversation: { kind, datingMatchId } } of memberships) {
    const chat = await eligible(async () => {
      if (kind === 'DATING') {
        if (!datingMatchId) return;
        const match = await dating.chatMatch(tx, userId, datingMatchId);
        if (!match.lowChatAt || !match.highChatAt) return;
      }
      return context(tx, userId, conversationId, false, kind === 'DATING' ? 'dating' : 'social');
    });
    if (!chat) continue;
    const visible = visibleHistory(chat, userId);
    // Never load a peer's ciphertext, reply targets, names or attachments.
    const authored = await tx.message.findMany({
      where: { AND: [visible, { senderId: userId }] },
      select: { clientId: true, senderId: true, conversationId: true, ciphertext: true,
        createdAt: true, attachment: { select: { assetId: true } } },
      orderBy: { sequence: 'asc' },
    });
    const mine = await tx.messageReaction.findMany({
      where: { userId, conversationId, message: visible }, select: { emoji: true },
    });
    if (!authored.length && !mine.length) continue;
    conversation++;
    for (const row of authored) {
      const file = row.attachment && await attachment(row.attachment.assetId, conversationId);
      if (!row.ciphertext && !file) continue;
      messages.push({
        conversation, createdAt: row.createdAt.toISOString(),
        text: row.ciphertext ? decryptText((key ??= messageKey()), row, row.ciphertext) : null,
        ...(file && { attachment: file }),
      });
    }
    for (const { emoji } of mine) reactions.push({ kind: 'message', conversation, reaction: emoji });
  }

  const authored = await tx.communityPost.findMany({
    where: { authorId: userId, removedAt: null }, select: { id: true },
  });
  for (const { id } of authored) {
    const post = await eligible(() => postContext(tx, userId, id));
    if (!post || post.authorId !== userId) continue;
    const payload = post.payload && typeof post.payload === 'object' && !Array.isArray(post.payload)
      ? post.payload : {};
    const options = payload.options;
    posts.push({
      text: post.text, createdAt: post.createdAt.toISOString(),
      ...(post.kind === 'POLL' && Array.isArray(options) && options.every(o => typeof o === 'string') && { options }),
      ...(post.kind === 'PHOTO' && typeof payload.assetId === 'string' &&
        { attachment: await attachment(payload.assetId, null) }),
    });
  }
  for (const { postId, reaction } of await tx.communityReaction.findMany({ where: { userId } })) {
    if (await eligible(() => postContext(tx, userId, postId))) reactions.push({ kind: 'post', reaction });
  }
  for (const { storyId, emoji } of await tx.storyReaction.findMany({ where: { userId } })) {
    if (await eligible(() => readStory(tx, userId, storyId))) reactions.push({ kind: 'story', reaction: emoji });
  }
  return { expiresAt: grant.expiresAt, account: grant.snapshot, messages, posts, reactions };
}
