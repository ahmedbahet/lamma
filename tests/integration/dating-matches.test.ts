import { randomUUIDv7 } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { events } from '../../packages/event-contracts/src';
import { publishStream } from '../../apps/worker/src/stream';
import { datingFixture } from './dating-fixture';

it('deduplicates simultaneous mutual likes, delivers private notices and preserves friendship on unmatch', async () => {
  const f = await datingFixture();
  try {
    const [a, b, c] = await Promise.all([
      f.participant('woman'),
      f.participant('man'),
      f.participant('man'),
    ]);
    const oneSided = { targetId: c.id, action: 'LIKE', requestId: randomUUIDv7() };
    expect((await (await a.request('dating/interactions', 'POST', oneSided)).json()).data).toEqual({
      accepted: true,
    });
    const privateSides = await Promise.all([
      a.request('dating/likes'),
      c.request('dating/likes'),
      c.request('dating/matches'),
    ]);
    for (const response of privateSides) expect((await response.json()).data.items).toEqual([]);
    expect(
      (await a.request('dating/interactions', 'POST', { ...oneSided, action: 'PASS' })).status,
    ).toBe(409);
    expect(
      (
        await c.request('dating/interactions', 'POST', {
          targetId: a.id,
          action: 'PASS',
          requestId: randomUUIDv7(),
        })
      ).status,
    ).toBe(200);
    expect((await (await a.request('dating/likes')).json()).data.items).toEqual([]);
    expect(
      await f.db.outboxEvent.count({
        where: { aggregateId: c.id, eventType: events.datingMatchNoticeRequested },
      }),
    ).toBe(0);

    const likeA = { targetId: b.id, action: 'LIKE', requestId: randomUUIDv7() };
    const likeB = { targetId: a.id, action: 'LIKE', requestId: randomUUIDv7() };
    const responses = await Promise.all([
      a.request('dating/interactions', 'POST', { ...likeA, targetId: likeA.targetId.toUpperCase() }),
      b.request('dating/interactions', 'POST', likeB),
      b.request('dating/interactions', 'POST', {
        ...likeB,
        targetId: likeB.targetId.toUpperCase(),
        requestId: likeB.requestId.toUpperCase(),
      }),
    ]);
    for (const response of responses) {
      expect(response.status).toBe(200);
      expect((await response.json()).data).toEqual({ accepted: true });
    }

    const [lowId, highId] = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
    const matches = await f.db.datingMatch.findMany({ where: { lowId, highId } });
    expect(matches).toHaveLength(1);
    const matchId = matches[0]!.id;
    expect(
      await f.db.outboxEvent.count({
        where: { correlationId: matchId, eventType: events.datingMatchNoticeRequested },
      }),
    ).toBe(2);
    const send = vi.fn(async () => undefined);
    await publishStream(f.db, send, a.id);
    await publishStream(f.db, send, b.id);
    await publishStream(f.db, send, b.id);
    expect(send).not.toHaveBeenCalled();
    const matchList = async (actor: typeof a, path = 'dating/matches') =>
      (await (await actor.request(path)).json()).data.items;
    expect(await matchList(a, 'dating/likes')).toMatchObject([
      { id: matchId, partner: { id: b.id }, unread: true },
    ]);
    expect(await matchList(b)).toMatchObject([
      { id: matchId, partner: { id: a.id }, unread: true },
    ]);
    expect((await a.request('dating/matches/read', 'POST', { matchId })).status).toBe(200);
    expect(await matchList(a)).toMatchObject([{ unread: false }]);
    expect((await c.request('dating/matches/unmatch', 'POST', { matchId })).status).toBe(404);
    await f.db.friendship.create({ data: { lowId, highId } });
    expect((await a.request('dating/matches/unmatch', 'POST', { matchId })).status).toBe(200);
    expect(await matchList(a)).toEqual([]);
    expect(await matchList(b)).toEqual([]);
    expect(await f.db.friendship.count({ where: { lowId, highId } })).toBe(1);
    expect(await f.db.datingMatch.count({ where: { lowId, highId } })).toBe(1);
    await f.db.outboxEvent.deleteMany({ where: { correlationId: matchId } });
  } finally {
    await f.close();
  }
}, 25000);
