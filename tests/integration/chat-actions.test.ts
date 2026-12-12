import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { pair } from '../../apps/api/src/friendships/friendships.repository';
import { events } from '../../packages/event-contracts/src';
import { fixture } from './profile-fixture';

it('applies private and shared actions with the edit window and opt-in receipts', async () => {
  const f = await fixture();
  const users: string[] = [];
  try {
    const a = await f.account();
    const b = await f.account();
    users.push(a.id, b.id);
    await f.db.friendship.create({ data: pair(a.id, b.id) });
    const opened = await a.request('chats/direct', 'POST', { userId: b.id });
    expect(opened.status).toBe(200);
    const path = 'chats/' + (await opened.json()).data.id;
    const timeline = path + '/messages';
    const send = async (actor: typeof a, text: string, replyToId?: string) => {
      const response = await actor.request(timeline, 'POST', {
        clientId: randomUUIDv7(),
        text,
        replyToId,
      });
      expect(response.status).toBe(200);
      return (await response.json()).data;
    };
    const first = await send(a, 'First fixture');
    const reply = await send(b, 'Synthetic reply', first.id);
    const action = (actor: typeof a, body: object, messageId = first.id) =>
      actor.request(timeline + '/' + messageId, 'POST', body);
    const read = async (actor: typeof a) =>
      (await (await actor.request(timeline)).json()).data.items;
    expect((await read(a))[1].replyToId).toBe(first.id);
    expect((await action(b, { action: 'edit', text: 'Forbidden' })).status).toBe(403);
    expect((await action(a, { action: 'edit', text: 'Edited fixture' })).status).toBe(200);
    expect((await action(b, { action: 'react', emoji: '👍' })).status).toBe(200);
    expect((await action(a, { action: 'pin', pinned: true })).status).toBe(200);
    const ack = { messageIds: [first.id], through: first.sequence };
    expect((await b.request(path + '/receipts', 'POST', ack)).status).toBe(200);
    expect((await read(a))[0]).toMatchObject({
      text: 'Edited fixture',
      pinned: true,
      deliveredTo: 1,
      readBy: 0,
      reactions: [{ emoji: '👍', count: 1, mine: false }],
    });
    const prefer = (input: object) => b.request(path + '/preferences', 'POST', input);
    expect((await prefer({ shareReads: true, mute: 'forever', archived: true })).status).toBe(200);
    expect((await b.request(path + '/receipts', 'POST', ack)).status).toBe(200);
    expect((await read(a))[0].readBy).toBe(1);
    const muted = await send(a, 'Muted fixture');
    expect(
      await f.db.outboxEvent.count({
        where: { correlationId: muted.id, eventType: events.notificationRequested },
      }),
    ).toBe(0);
    const archive = await (await b.request('chats?archived=true')).json();
    expect(archive.data.items).toHaveLength(1);
    expect((await prefer({ shareReads: false })).status).toBe(200);
    expect((await read(a))[0].readBy).toBe(0);
    expect((await action(b, { action: 'hide' })).status).toBe(200);
    expect(
      (await read(b)).find((message: { id: string }) => message.id === reply.id).replyToId,
    ).toBeNull();
    expect((await read(b)).some((message: { id: string }) => message.id === first.id)).toBe(false);
    await f.db.message.update({
      where: { id: first.id },
      data: { createdAt: new Date(Date.now() - 16 * 60000) },
    });
    expect((await action(a, { action: 'edit', text: 'Expired edit' })).status).toBe(403);
    expect((await action(a, { action: 'delete' })).status).toBe(200);
    expect((await read(a))[0]).toMatchObject({
      deleted: true,
      text: null,
      pinned: false,
      reactions: [],
    });
    const deleted = await f.db.message.findUniqueOrThrow({ where: { id: first.id } });
    expect(deleted.ciphertext).toBeNull();
  } finally {
    await f.db.outboxEvent.deleteMany({ where: { aggregateId: { in: users } } });
    await f.db.conversation.deleteMany({ where: { creatorId: { in: users } } });
    await f.close();
  }
}, 30000);
