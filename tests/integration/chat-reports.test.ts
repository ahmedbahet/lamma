import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { pair } from '../../apps/api/src/friendships/friendships.repository';
import { fixture } from './profile-fixture';

it('records one report from a viewer with access and never echoes it in chat', async () => {
  const f = await fixture();
  let chatId: string | undefined;
  try {
    const [sender, recipient, outsider] = await Promise.all([
      f.account(),
      f.account(),
      f.account(),
    ]);
    await f.db.friendship.create({ data: pair(sender.id, recipient.id) });
    const chat = await sender.request('chats/direct', 'POST', { userId: recipient.id });
    expect(chat.status).toBe(200);
    chatId = (await chat.json()).data.id;
    const endpoint = 'chats/' + chatId + '/messages';
    const sent = await sender.request(endpoint, 'POST', {
      clientId: randomUUIDv7(),
      text: 'Synthetic report target',
    });
    expect(sent.status).toBe(200);
    const messageId = (await sent.json()).data.id;
    const report = endpoint + '/' + messageId + '/report';
    expect((await outsider.request(report, 'POST', { reason: 'spam' })).status).toBe(404);
    expect((await sender.request(report, 'POST', { reason: 'spam' })).status).toBe(404);
    expect(
      (await recipient.request(report, 'POST', { reason: 'spam', notes: 'ignored' })).status,
    ).toBe(400);
    const responses = await Promise.all([
      recipient.request(report, 'POST', { reason: 'spam' }),
      recipient.request(report, 'POST', { reason: 'spam' }),
    ]);
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(await f.db.messageReport.findMany({ where: { messageId } })).toMatchObject([
      { reporterId: recipient.id, reason: 'spam' },
    ]);
    const page = (await (await sender.request(endpoint)).json()).data.items;
    expect(page[0]).not.toHaveProperty('reports');
    expect(
      (await recipient.request(endpoint + '/' + messageId, 'POST', { action: 'hide' })).status,
    ).toBe(200);
    expect((await recipient.request(report, 'POST', { reason: 'other' })).status).toBe(404);
  } finally {
    if (chatId) await f.db.conversation.delete({ where: { id: chatId } });
    await f.close();
  }
}, 30000);
