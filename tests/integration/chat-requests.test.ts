import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';

it('isolates initial messages, enforces the request cap, and authorizes only the recipient to act', async () => {
  const f = await fixture();
  const users: string[] = [];
  try {
    const sender = await f.account();
    const recipient = await f.account();
    const reporter = await f.account();
    const blocker = await f.account();
    const decliner = await f.account();
    users.push(sender.id, recipient.id, reporter.id, blocker.id, decliner.id);
    const draft = {
      userId: recipient.id,
      initial: { clientId: randomUUIDv7(), text: 'Synthetic request' },
    };
    expect((await sender.request('chats/direct', 'POST', { userId: recipient.id })).status).toBe(
      403,
    );
    expect(
      (
        await sender.request('chats/direct', 'POST', {
          ...draft,
          initial: { ...draft.initial, text: 'x'.repeat(501) },
        })
      ).status,
    ).toBe(400);
    const retry = await Promise.all(
      [1, 2].map(() => sender.request('chats/direct', 'POST', draft)),
    );
    expect(retry.map(({ status }) => status)).toEqual([200, 200]);
    const [first, second] = await Promise.all(retry.map(async (r) => (await r.json()).data));
    expect(second.id).toBe(first.id);
    const path = 'chats/' + first.id;
    const send = (actor = sender) =>
      actor.request(path + '/messages', 'POST', {
        clientId: randomUUIDv7(),
        text: 'Synthetic follow-up',
      });
    const all = await (await recipient.request('chats')).json();
    expect(all.data.items).toEqual([]);
    const inbox = await (await recipient.request('chats?tab=requests')).json();
    expect(inbox.data.items[0].request).toEqual({ incoming: true });
    const pending = await (await recipient.request(path + '/messages')).json();
    expect(pending.data.items).toHaveLength(1);
    expect((await send()).status).toBe(403);
    expect((await send(recipient)).status).toBe(403);
    expect((await sender.request(path + '/request', 'POST', { action: 'accept' })).status).toBe(
      404,
    );
    expect((await recipient.request(path + '/request', 'POST', { action: 'accept' })).status).toBe(
      200,
    );
    expect((await send()).status).toBe(200);
    expect((await (await recipient.request('chats')).json()).data.items[0].id).toBe(first.id);

    for (const [actor, action] of [
      [reporter, 'report'],
      [blocker, 'block'],
      [decliner, 'decline'],
    ] as const) {
      const opened = await sender.request('chats/direct', 'POST', {
        userId: actor.id,
        initial: { ...draft.initial, clientId: randomUUIDv7() },
      });
      expect(opened.status).toBe(200);
      const { data } = await opened.json();
      const endpoint = 'chats/' + data.id;
      expect((await actor.request(endpoint + '/request', 'POST', { action })).status).toBe(200);
      expect((await sender.request(endpoint + '/messages')).status).toBe(404);
      if (action === 'report') {
        const audit = await f.db.auditLog.findFirst({ where: { resourceId: data.id } });
        expect(audit?.action).toBe('chat.request.reported');
      }
      if (action === 'block') {
        expect(
          await f.db.userBlock.count({ where: { ownerId: actor.id, targetId: sender.id } }),
        ).toBe(1);
      }
    }
    const extra = await Promise.all(Array.from({ length: 7 }, () => f.account()));
    users.push(...extra.map(({ id }) => id));
    const extraResponses = await Promise.all(
      extra.map(({ id }) =>
        sender.request('chats/direct', 'POST', {
          userId: id,
          initial: { ...draft.initial, clientId: randomUUIDv7() },
        }),
      ),
    );
    expect(extraResponses.map(({ status }) => status).sort()).toEqual([
      200, 200, 200, 200, 200, 200, 429,
    ]);
    expect(await f.db.messageRequest.count({ where: { senderId: sender.id } })).toBe(10);
  } finally {
    await f.db.outboxEvent.deleteMany({ where: { aggregateId: { in: users } } });
    await f.db.auditLog.deleteMany({
      where: { actorId: { in: users }, action: 'chat.request.reported' },
    });
    await f.db.conversation.deleteMany({ where: { creatorId: { in: users } } });
    await f.close();
  }
}, 40000);
