import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';

it('enforces private recipient choices for new requests and preserves existing chats', async () => {
  const f = await fixture();
  const [sender, recipient] = await Promise.all([f.account(), f.account()]);
  const settings = 'settings/interactions';
  try {
    expect((await recipient.request(settings, 'PATCH', { userId: sender.id, friendRequests: 'NONE' })).status).toBe(400);
    expect((await recipient.request(settings, 'PATCH', { friendRequests: 'NONE', messageRequests: 'FRIENDS' })).status).toBe(200);
    expect((await (await sender.request(settings)).json()).data).toMatchObject({
      friendRequests: 'ANYONE', messageRequests: 'ANYONE',
    });
    expect((await sender.request('friendships/requests', 'POST', { userId: recipient.id, requestId: randomUUIDv7() })).status).toBe(404);
    expect((await sender.request('chats/direct', 'POST', {
      userId: recipient.id, initial: { clientId: randomUUIDv7(), text: 'Synthetic request' },
    })).status).toBe(404);
    const [lowId, highId] = [sender.id, recipient.id].sort() as [string, string];
    await f.db.friendship.create({ data: { lowId, highId } });
    const open = await sender.request('chats/direct', 'POST', { userId: recipient.id });
    expect(open.status).toBe(200);
    const path = 'chats/' + (await open.json()).data.id;
    expect((await sender.request(path + '/messages', 'POST', { clientId: randomUUIDv7(), text: 'Synthetic message' })).status).toBe(200);
    expect((await recipient.request(path + '/preferences', 'POST', { shareReads: true })).status).toBe(200);
    expect((await recipient.request(path + '/receipts', 'POST', { messageIds: [], through: 1 })).status).toBe(200);
    expect((await (await sender.request(path + '/messages')).json()).data.items[0].readBy).toBe(1);
    expect((await recipient.request(settings, 'PATCH', { shareReadReceipts: false })).status).toBe(200);
    expect((await (await sender.request(path + '/messages')).json()).data.items[0].readBy).toBe(0);
    expect((await (await recipient.request(settings)).json()).data).toMatchObject({
      friendRequests: 'NONE', messageRequests: 'FRIENDS', shareReadReceipts: false,
    });
  } finally {
    await f.db.conversation.deleteMany({ where: { creatorId: sender.id } });
    await f.close();
  }
}, 25000);
