import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { pair } from '../../apps/api/src/friendships/friendships.repository';
import { publishStream } from '../../apps/worker/src/stream';
import { events } from '../../packages/event-contracts/src';
import { fixture } from './profile-fixture';

it('enforces direct blocks and group roles, capacity and history across removal and readmission', async () => {
  const f = await fixture();
  const ids: string[] = [];
  const filler: string[] = [];
  let actorId: string | undefined;
  try {
    const [owner, member, admin, candidate] = (await Promise.all(
      Array.from({ length: 4 }, () => f.account()),
    )) as [
      Awaited<ReturnType<typeof f.account>>,
      Awaited<ReturnType<typeof f.account>>,
      Awaited<ReturnType<typeof f.account>>,
      Awaited<ReturnType<typeof f.account>>,
    ];
    ids.push(owner.id, member.id, admin.id, candidate.id);
    actorId = owner.id;
    await f.db.friendship.createMany({
      data: [member, admin, candidate].map((user) => pair(owner.id, user.id)),
    });
    const open = await Promise.all([
      owner.request('chats/direct', 'POST', { userId: member.id }),
      member.request('chats/direct', 'POST', { userId: owner.id }),
    ]);
    expect(open.map(({ status }) => status)).toEqual([200, 200]);
    const [direct, duplicate] = await Promise.all(open.map(async (r) => (await r.json()).data));
    expect(direct.id).toBe(duplicate.id);
    const directPath = 'chats/' + direct.id;

    const create = () => owner.request('chats/groups', 'POST', group);
    const group = {
      clientId: randomUUIDv7(),
      name: 'Synthetic group',
      memberIds: [member.id, admin.id],
    };
    const created = await create();
    expect(created.status).toBe(200);
    const path = 'chats/' + (await created.json()).data.id;
    expect((await (await create()).json()).data.id).toBe(path.split('/').at(-1));
    const id = path.split('/').at(-1)!;
    const groupAction = (action: object, actor = owner) =>
      actor.request(path + '/group', 'POST', action);
    expect((await groupAction({ action: 'remove', userId: owner.id }, member)).status).toBe(403);
    expect((await groupAction({ action: 'role', userId: admin.id, role: 'ADMIN' })).status).toBe(
      200,
    );
    expect((await groupAction({ action: 'remove', userId: owner.id }, admin)).status).toBe(403);
    const write = (text: string) =>
      owner.request(path + '/messages', 'POST', { clientId: randomUUIDv7(), text });
    expect((await write('Before removal')).status).toBe(200);
    expect((await groupAction({ action: 'remove', userId: member.id }, admin)).status).toBe(200);
    expect((await write('While away')).status).toBe(200);
    for (const endpoint of [path, path + '/messages?after=0']) {
      expect((await member.request(endpoint)).status).toBe(404);
    }
    expect(
      (
        await member.request(path + '/messages', 'POST', {
          clientId: randomUUIDv7(),
          text: 'Removed member',
        })
      ).status,
    ).toBe(404);
    const emitted: string[] = [];
    await publishStream(
      f.db,
      async (event) => {
        emitted.push(event.eventType);
      },
      member.id,
    );
    expect(emitted.filter((event) => event === events.chatChanged)).toHaveLength(1);
    expect(
      await f.db.notification.count({ where: { userId: member.id, conversationId: id } }),
    ).toBe(0);

    const addedUsers = await f.db.user.createManyAndReturn({
      data: Array.from({ length: 97 }, () => ({ state: 'ACTIVE' as const })),
      select: { id: true },
    });
    filler.push(...addedUsers.map((user) => user.id));
    await f.db.conversationMember.createMany({
      data: filler.map((userId) => ({ conversationId: id, userId })),
    });
    const adds = await Promise.all([
      groupAction({ action: 'add', userId: member.id }),
      groupAction({ action: 'add', userId: candidate.id }),
    ]);
    expect(adds.map(({ status }) => status).sort()).toEqual([200, 409]);
    const admitted = adds[0].status === 200 ? member : candidate;
    expect((await write('After admission')).status).toBe(200);
    const recovered = await (await admitted.request(path + '/messages?after=0')).json();
    expect(recovered.data.items.map((message: { text: string }) => message.text)).toEqual([
      'After admission',
    ]);
    expect((await owner.request('friendships/blocks/' + member.id, 'POST', {})).status).toBe(200);
    expect((await owner.request(directPath)).status).toBe(404);
    expect((await member.request(directPath)).status).toBe(404);
  } finally {
    await f.db.outboxEvent.deleteMany({ where: { aggregateId: { in: [...ids, ...filler] } } });
    if (actorId) await f.db.conversation.deleteMany({ where: { creatorId: { in: ids } } });
    if (filler.length) await f.db.user.deleteMany({ where: { id: { in: filler } } });
    await f.close();
  }
}, 40000);
