import { randomUUIDv7 } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { events } from '../../packages/event-contracts/src';
import { publishStream } from '../../apps/worker/src/stream';
import { datingFixture } from './dating-fixture';

it('keeps one-sided signals private from free and Plus accounts and enforces mutuality and slot limits', async () => {
  const f = await datingFixture('aswan');
  let premiumOrder: string | undefined;
  let matchId: string | undefined;
  try {
    const a = await f.participant('woman');
    const b = await f.participant('man');
    const peers = await Promise.all(Array.from({ length: 5 }, () => f.participant('man')));
    const subscription = await f.db.subscription.create({
      data: { userId: b.id, plan: 'plus_monthly' },
    });
    const order = await f.db.order.create({
      data: {
        userId: b.id,
        requestId: randomUUIDv7(),
        product: 'plus_monthly',
        amount: 1,
        currency: 'EGP',
        status: 'PAID',
      },
    });
    premiumOrder = order.id;
    await f.db.plusGrant.create({
      data: {
        orderId: order.id,
        subscriptionId: subscription.id,
        startsAt: new Date(Date.now() - 60000),
        endsAt: new Date(Date.now() + 86400000),
      },
    });
    const get = async (path: string) => {
      const res = await b.request(path);
      const body = await res.json();
      return { status: res.status, payload: body.data ?? body.error };
    };
    const paths = [
      'dating/crushes',
      'dating/likes',
      'dating/matches',
      'dating/discover',
      'notifications',
      'realtime/sync?since=0',
      'search?q=' + a.username,
      'profiles/' + a.username,
      'home',
      'payments/billing',
      'payments/billing/stats',
    ];
    const baseline = await Promise.all(paths.map(get));
    expect(baseline.every(({ status }) => status === 200)).toBe(true);
    expect(baseline.at(-2)?.payload).toMatchObject({ status: 'ACTIVE' });

    const crush = (actor: typeof a, slot: number, targetId: string, requestId = randomUUIDv7()) =>
      actor.request('dating/crushes', 'PUT', { action: 'SET', slot, targetId, requestId });
    const withdraw = (slot: number) =>
      a.request('dating/crushes', 'PUT', { action: 'REMOVE', slot, requestId: randomUUIDv7() });
    const slots = async (actor: typeof a) =>
      (await (await actor.request('dating/crushes')).json()).data;
    const requestId = randomUUIDv7();
    expect(
      (
        await a.request('dating/interactions', 'POST', {
          targetId: b.id,
          action: 'LIKE',
          requestId: randomUUIDv7(),
        })
      ).status,
    ).toBe(200);
    expect((await (await crush(a, 1, b.id, requestId)).json()).data).toEqual({ accepted: true });
    expect((await crush(a, 1, b.id, requestId)).status).toBe(200);
    expect((await crush(a, 2, b.id, requestId)).status).toBe(409);
    expect(await slots(a)).toEqual({ occupied: [1] });
    expect(await slots(b)).toEqual({ occupied: [] });
    expect(await Promise.all(paths.map(get))).toEqual(baseline);
    for (const key of [
      'targetId',
      'ownerId',
      'actorId',
      'crushedBy',
      'includeHidden',
      'premium',
      'received',
      'senderId',
    ]) {
      for (const path of ['dating/crushes', 'dating/likes', 'dating/matches']) {
        const attempt = await get(path + '?' + key + '=' + a.id);
        expect(attempt.status).toBe(400);
        expect(JSON.stringify(attempt.payload)).not.toContain(a.id);
      }
    }
    expect(
      await f.db.outboxEvent.count({
        where: { aggregateId: { in: [a.id, b.id] }, eventType: events.datingMatchNoticeRequested },
      }),
    ).toBe(0);
    expect(
      await f.db.secretCrushIntent.findUnique({
        where: { actorId_requestId: { actorId: a.id, requestId } },
      }),
    ).not.toHaveProperty('targetId');

    for (const [index, peer] of peers.slice(0, 4).entries())
      expect((await crush(a, index + 2, peer.id)).status).toBe(200);
    const replacement = peers[4]!;
    expect(await slots(a)).toEqual({ occupied: [1, 2, 3, 4, 5] });
    expect((await crush(a, 6, replacement.id)).status).toBe(400);
    expect((await withdraw(1)).status).toBe(200);
    expect(await f.db.secretCrush.count({ where: { actorId: a.id, targetId: b.id } })).toBe(0);
    expect((await crush(a, 2, replacement.id)).status).toBe(200);
    for (let index = 0; index < 3; index++)
      expect((await crush(a, 2, replacement.id)).status).toBe(200);
    const reciprocal = await Promise.all([crush(a, 1, b.id), crush(b, 1, a.id)]);
    expect(reciprocal.map(({ status }) => status)).toEqual([200, 200]);
    expect((await crush(a, 2, replacement.id)).status).toBe(429);
    expect((await withdraw(2)).status).toBe(200);
    const [lowId, highId] = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
    const matches = await f.db.datingMatch.findMany({ where: { lowId, highId } });
    expect(matches).toHaveLength(1);
    matchId = matches[0]!.id;
    const send = vi.fn(async () => undefined);
    await publishStream(f.db, send, b.id);
    expect(send).not.toHaveBeenCalled();
    expect(await get('notifications')).toEqual(baseline[4]);
    expect(await get('realtime/sync?since=0')).toEqual(baseline[5]);
    const matchFeed = await get('dating/matches');
    expect(matchFeed.payload).toMatchObject({
      items: [{ id: matchId, unread: true, partner: { id: a.id } }],
    });
    expect(JSON.stringify(matchFeed.payload)).not.toContain('crush');
  } finally {
    if (matchId) await f.db.outboxEvent.deleteMany({ where: { correlationId: matchId } });
    if (premiumOrder) {
      await f.db.plusGrant.deleteMany({ where: { orderId: premiumOrder } });
      await f.db.order.delete({ where: { id: premiumOrder } });
    }
    await f.close();
  }
}, 35000);
