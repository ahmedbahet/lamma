import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { events } from '../../packages/event-contracts/src';
import { fixture } from './profile-fixture';

it('authenticates chat sends and commits one encrypted message and one fan-out on concurrent retries', async () => {
  const f = await fixture();
  let conversationId: string | undefined;
  const users: string[] = [];
  try {
    const [sender, recipient, stranger] = await Promise.all([
      f.account(),
      f.account(),
      f.account(),
    ]);
    users.push(sender.id, recipient.id, stranger.id);
    const conversation = await f.db.conversation.create({
      data: {
        kind: 'GROUP',
        creatorId: sender.id,
        creationKey: randomUUIDv7(),
        name: 'Synthetic group',
        members: { create: [{ userId: sender.id }, { userId: recipient.id }] },
      },
    });
    conversationId = conversation.id;
    const path = 'chats/' + conversationId + '/messages';
    const input = { clientId: randomUUIDv7(), text: 'رسالة تجريبية + test 😀' };
    expect((await stranger.request(path, 'POST', input)).status).toBe(404);
    expect((await sender.request(path, 'POST', { ...input, text: ' ' })).status).toBe(400);
    const responses = await Promise.all(
      Array.from({ length: 8 }, () => sender.request(path, 'POST', input)),
    );
    expect(responses.map((response) => response.status)).toEqual(Array(8).fill(200));
    const acks = await Promise.all(responses.map(async (response) => (await response.json()).data));
    expect(acks).toEqual(Array(8).fill(acks[0]));
    const row = await f.db.message.findUniqueOrThrow({ where: { id: acks[0].id } });
    expect(row.sequence).toBe(1);
    expect(Buffer.from(row.ciphertext!).includes(Buffer.from(input.text))).toBe(false);
    const deliveries = await f.db.outboxEvent.findMany({ where: { correlationId: row.id } });
    expect(deliveries.filter(({ eventType }) => eventType === events.chatChanged)).toHaveLength(2);
    const notice = deliveries.find(({ eventType }) => eventType === events.notificationRequested);
    expect(notice?.aggregateId).toBe(recipient.id);
    expect(JSON.stringify(deliveries)).not.toContain(input.text);
  } finally {
    await f.db.outboxEvent.deleteMany({ where: { aggregateId: { in: users } } });
    if (conversationId) await f.db.conversation.delete({ where: { id: conversationId } });
    await f.close();
  }
}, 25000);
