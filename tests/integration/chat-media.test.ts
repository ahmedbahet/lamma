import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { storage } from '../../packages/config/src/storage';
import { pair } from '../../apps/api/src/friendships/friendships.repository';
import { processAsset } from '../../apps/media-worker/src/processor';
import { fixture } from './profile-fixture';

it('rechecks membership, history and blocks on issued chat attachment links', async () => {
  const f = await fixture();
  const bytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );
  let chatId: string | undefined;
  let assetId: string | undefined;
  try {
    const [owner, member, outsider] = await Promise.all([f.account(), f.account(), f.account()]);
    await f.db.friendship.create({ data: pair(owner.id, member.id) });
    const group = await owner.request('chats/groups', 'POST', {
      clientId: randomUUIDv7(),
      name: 'Synthetic media group',
      memberIds: [member.id],
    });
    expect(group.status).toBe(200);
    chatId = (await group.json()).data.id;
    const chat = 'chats/' + chatId;
    const ticket = await owner.request('media/uploads', 'POST', {
      chatId,
      idempotencyKey: randomUUIDv7(),
      bytes: bytes.length,
    });
    expect(ticket.status).toBe(200);
    const upload = (await ticket.json()).data;
    assetId = upload.id;
    const put = await fetch(upload.url, {
      method: 'PUT',
      headers: { 'If-None-Match': '*' },
      body: new Uint8Array(bytes),
    });
    expect(put.ok).toBe(true);
    expect((await owner.request('media/uploads/' + assetId + '/complete', 'POST', {})).status).toBe(
      200,
    );
    await processAsset(f.db, upload.id);
    const link = 'media/links/' + assetId + '?variant=display';
    expect((await owner.request(link)).status).toBe(404);
    const send = { clientId: randomUUIDv7(), attachmentId: assetId };
    const writes = await Promise.all([
      owner.request(chat + '/messages', 'POST', send),
      owner.request(chat + '/messages', 'POST', send),
    ]);
    expect(writes.map((response) => response.status)).toEqual([200, 200]);
    const acks = await Promise.all(writes.map(async (response) => (await response.json()).data));
    expect(acks[0]).toEqual(acks[1]);
    expect((await outsider.request(link)).status).toBe(404);
    const timeline = await member.request(chat + '/messages');
    expect((await timeline.json()).data.items[0].attachment).toEqual({ id: assetId, video: false });
    const signed = (await (await member.request(link)).json()).data.url.slice('/api/v1/'.length);
    expect((await member.request(signed)).status).toBe(200);
    expect((await outsider.request(signed)).status).toBe(404);
    expect((await member.request('friendships/blocks/' + owner.id, 'POST', {})).status).toBe(200);
    expect((await member.request(signed)).status).toBe(404);
    expect(
      (await member.request('friendships/blocks/' + owner.id + '/remove', 'POST', {})).status,
    ).toBe(200);
    expect((await member.request(signed)).status).toBe(200);
    expect(
      (await owner.request(chat + '/group', 'POST', { action: 'remove', userId: member.id }))
        .status,
    ).toBe(200);
    expect((await member.request(signed)).status).toBe(404);
    await f.db.friendship.create({ data: pair(owner.id, member.id) });
    expect(
      (await owner.request(chat + '/group', 'POST', { action: 'add', userId: member.id })).status,
    ).toBe(200);
    expect((await member.request(link)).status).toBe(404);
  } finally {
    if (chatId) await f.db.conversation.delete({ where: { id: chatId } });
    if (assetId) {
      const store = storage();
      await store.remove('quarantine/' + assetId);
      for (const name of ['profile', 'display', 'thumbnail'])
        await store.remove('media/' + assetId + '/' + name + '.webp');
    }
    await f.close();
  }
}, 30000);
