import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { storage } from '../../packages/config/src/storage';
import { pair } from '../../apps/api/src/friendships/friendships.repository';
import { PasswordService } from '../../apps/api/src/auth/password.service';
import { processPrivacyExport } from '../../apps/worker/src/privacy-export';
import { fixture } from './profile-fixture';

it('downloads only currently accessible authored content and private owner attachments', async () => {
  if (process.env.NODE_ENV === 'production' || !['STORAGE_ENDPOINT', 'DATABASE_URL'].every(
    k => ['localhost', '127.0.0.1'].includes(new URL(process.env[k]!).hostname))) throw Error('Local only');
  const f = await fixture();
  const db = f.db;
  const files: string[] = [];
  let conversationId: string | undefined;
  let ownerId: string | undefined;
  try {
    const [owner, peer] = await Promise.all([f.account(), f.account()]);
    const userId = owner.id;
    ownerId = userId;
    const password = 'Synthetic ' + randomUUIDv7();
    const hash = await new PasswordService({ contains: async () => false }).hash(password);
    await db.passwordCredential.create({ data: { userId, hash } });
    await db.friendship.create({ data: pair(userId, peer.id) });
    const group = await peer.request('chats/groups', 'POST', {
      name: 'Private group name', clientId: randomUUIDv7(), memberIds: [userId],
    });
    expect(group.status).toBe(200);
    const chatId: string = (await group.json()).data.id;
    conversationId = chatId;
    const send = async (from: typeof owner, text: string, file = false) => {
      let attachmentId;
      if (file) {
        const asset = await db.mediaAsset.create({ data: {
          ownerId: from.id, key: randomUUIDv7(), bytes: 3, state: 'READY', chatOnly: true, chatId,
        } });
        attachmentId = asset.id;
        const key = 'media/' + attachmentId + '/display.webp';
        files.push(key);
        await storage().put(key, Buffer.from(text));
      }
      const response = await from.request('chats/' + chatId + '/messages', 'POST', {
        text, clientId: randomUUIDv7(), attachmentId,
      });
      expect(response.status).toBe(200);
      return (await response.json()).data.id as string;
    };
    const mine = await send(owner, 'my text', true);
    const theirs = await send(peer, 'peer-private@example.invalid', true);
    const hidden = await send(owner, 'hidden text');
    await db.safetyReport.create({ data: {
      source: 'message', sourceKey: randomUUIDv7(), reporterId: peer.id, reason: 'private evidence',
      evidence: { create: { subjectId: mine } },
    } });
    await db.messageReaction.createMany({ data: [
      { conversationId: chatId, messageId: theirs, userId, emoji: '👍' },
      { conversationId: chatId, messageId: mine, userId: peer.id, emoji: '😂' },
    ] });
    const community = await db.community.create({ data: {
      creatorId: userId, name: 'test', requestId: randomUUIDv7(), visibility: 'PRIVATE',
    } });
    await db.communityMember.create({ data: { communityId: community.id, userId, role: 'OWNER' } });
    await db.communityPost.create({ data: {
      authorId: userId, communityId: community.id, requestId: randomUUIDv7(), kind: 'TEXT',
      text: 'my post', payload: { other: 'private metadata' },
    } });
    const path = 'settings/privacy-rights/export';
    const download = () => owner.request(path + '/download', 'POST', {});
    expect((await download()).status).toBe(403);
    expect((await owner.request(path, 'POST', { password })).status).toBe(200);
    await processPrivacyExport(db, new Date(), userId);
    await db.messageReceipt.upsert({
      where: { conversationId_messageId_userId: { conversationId: chatId, messageId: hidden, userId } },
      create: { messageId: hidden, userId, conversationId: chatId, hiddenAt: new Date() },
      update: { hiddenAt: new Date() },
    });
    expect((await peer.request(path + '/download', 'POST', {})).status).toBe(403);
    const response = await download();
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toContain('no-store');
    const { data } = await response.json();
    expect(data.messages).toEqual([expect.objectContaining({ conversation: 1, text: 'my text' })]);
    expect(data.reactions).toEqual([{ kind: 'message', reaction: '👍', conversation: 1 }]);
    expect(data.posts).toEqual([expect.objectContaining({ text: 'my post' })]);
    const serialized = JSON.stringify(data);
    for (const excluded of [peer.id, peer.username, chatId, mine, 'Private group name', 'peer-private',
      'private metadata', 'hidden text', 'private evidence', files[1]!.split('/')[1]!])
      expect(serialized).not.toContain(excluded);
    const file = data.messages[0].attachment;
    expect(file.expires).toBeLessThanOrEqual(Date.parse(data.expiresAt));
    const url = file.url.slice('/api/v1/'.length);
    expect(await (await owner.request(url)).text()).toBe('my text');
    expect((await peer.request(url)).status).toBe(404);
    await db.conversationMember.update({
      where: { conversationId_userId: { conversationId: chatId, userId } }, data: { removedAt: new Date() },
    });
    expect((await owner.request(url)).status).toBe(404);
    expect((await (await download()).json()).data).toMatchObject({ messages: [], reactions: [] });
    await db.dataExportRequest.update({ where: { userId }, data: { expiresAt: new Date(0) } });
    expect((await download()).status).toBe(403);
  } finally {
    await Promise.all(files.map(key => storage().remove(key)));
    if (conversationId) await db.conversation.deleteMany({ where: { id: conversationId } });
    if (ownerId) await db.passwordCredential.deleteMany({ where: { userId: ownerId } });
    await f.close();
  }
}, 90000);
