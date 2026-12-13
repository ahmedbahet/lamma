import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { pair } from '../../apps/api/src/friendships/friendships.repository';
import { fixture } from './profile-fixture';

it('matches normalized Arabic only in visible history and forwards authored text once', async () => {
  const f = await fixture();
  const conversations: string[] = [];
  try {
    const [owner, peer, other] = await Promise.all([f.account(), f.account(), f.account()]);
    await f.db.friendship.createMany({
      data: [peer, other].map((user) => pair(owner.id, user.id)),
    });
    for (const user of [peer, other]) {
      const response = await owner.request('chats/direct', 'POST', { userId: user.id });
      expect(response.status).toBe(200);
      conversations.push((await response.json()).data.id);
    }
    const [source, target] = conversations.map((id) => 'chats/' + id);
    const text = 'أَحــمد عَلَى ١٢ Egyptian';
    const sent = await owner.request(source + '/messages', 'POST', {
      clientId: randomUUIDv7(),
      text,
    });
    expect(sent.status).toBe(200);
    const messageId = (await sent.json()).data.id;
    const search = (account: typeof owner) =>
      account.request(source + '/search', 'POST', { query: 'احمد علي 12 egyptian' });
    const found = await search(peer);
    expect(found.status).toBe(200);
    expect((await found.json()).data.items).toMatchObject([{ id: messageId, text }]);
    expect((await search(other)).status).toBe(404);
    const forward = source + '/messages/' + messageId + '/forward';
    const input = { clientId: randomUUIDv7(), destinationId: conversations[1] };
    expect((await peer.request(forward, 'POST', input)).status).toBe(404);
    const writes = await Promise.all([
      owner.request(forward, 'POST', input),
      owner.request(forward, 'POST', input),
    ]);
    expect(writes.map((item) => item.status)).toEqual([200, 200]);
    const received = await other.request(target + '/messages');
    expect((await received.json()).data.items).toMatchObject([
      { text, forwarded: true, replyToId: null },
    ]);
    expect(
      (await peer.request(source + '/messages/' + messageId, 'POST', { action: 'hide' })).status,
    ).toBe(200);
    expect((await (await search(peer)).json()).data.items).toEqual([]);
    expect((await owner.request('friendships/blocks/' + peer.id, 'POST', {})).status).toBe(200);
    expect((await search(peer)).status).toBe(404);
  } finally {
    await f.db.conversation.deleteMany({ where: { id: { in: conversations } } });
    await f.close();
  }
}, 30000);
