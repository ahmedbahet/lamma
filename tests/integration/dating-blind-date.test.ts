import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { datingFixture } from './dating-fixture';

it('runs three anonymous Compatibility rounds and reveals the dating profile only after two final choices', async () => {
  const f = await datingFixture('luxor');
  const sessionIds: string[] = [];
  try {
    const [a, b, outsider] = await Promise.all([
      f.participant('woman'),
      f.participant('man'),
      f.participant('woman'),
    ]);
    const answer = (value: number) => ({ answers: [{ question: 'planning', value }] });
    expect((await a.request('dating/compatibility', 'PUT', answer(5))).status).toBe(200);
    expect((await b.request('dating/compatibility', 'PUT', answer(4))).status).toBe(200);
    const cards = (await (await a.request('dating/discover')).json()).data.items;
    expect(cards).toMatchObject([{ id: b.id, answerSimilarity: 75, confidence: 15 }]);
    expect(JSON.stringify(cards)).not.toContain('planning');

    const view = async (actor: typeof a) =>
      (await (await actor.request('dating/blind-date')).json()).data;
    const enter = async (actor: typeof a) => {
      const response = await actor.request('dating/blind-date/queue', 'POST', {});
      const body = await response.json();
      expect(response.status, JSON.stringify(body)).toBe(200);
      return body.data;
    };
    const queued = await enter(a);
    const sessionId: string = queued.sessionId;
    sessionIds.push(sessionId);
    expect(queued.stage).toBe('QUEUED');
    expect(await enter(b)).toMatchObject({ sessionId, stage: 'PLAYING', turn: 0, prompt: null });

    const choose = (actor: typeof a, turn: number, choice: string) =>
      actor.request('dating/blind-date', 'POST', {
        action: 'CHOOSE',
        sessionId,
        requestId: randomUUIDv7(),
        turn,
        choice,
      });
    const check = async (actor: typeof a, turn: number, choice: string) => {
      const response = await choose(actor, turn, choice);
      const body = await response.json();
      expect(response.status, JSON.stringify(body)).toBe(200);
      return body.data;
    };
    const anonymous = (data: unknown) => {
      const payload = JSON.stringify(data);
      for (const withheld of [a.id, b.id, a.username, b.username, 'displayName', 'profile'])
        expect(payload).not.toContain(withheld);
    };
    expect((await choose(outsider, 0, 'consentYes')).status).toBe(404);
    anonymous(await check(a, 0, 'consentYes'));
    expect(await view(b)).toMatchObject({ stage: 'PLAYING', turn: 0, prompt: null });
    expect((await choose(a, 1, 'a')).status).toBe(409);
    anonymous(await check(b, 0, 'consentYes'));
    for (const [index, [left, right]] of [
      ['a', 'a'],
      ['b', 'a'],
      ['skip', 'b'],
    ].entries()) {
      const turn = index + 1;
      anonymous(await check(a, turn, left!));
      anonymous(await check(b, turn, right!));
    }
    const phrase = { action: 'SAY', sessionId, requestId: randomUUIDv7(), phrase: 'good_game' };
    expect((await a.request('dating/blind-date', 'POST', phrase)).status).toBe(200);
    expect(await view(b)).toMatchObject({
      turn: 4,
      summary: { matched: 1, different: 1, declined: 1 },
      messages: [{ mine: false, phrase: 'good_game' }],
    });
    anonymous(await check(a, 4, 'shareYes'));
    anonymous(await view(b));
    expect((await (await b.request('dating/matches')).json()).data.items).toEqual([]);
    const revealed = await check(b, 4, 'shareYes');
    expect(revealed).toMatchObject({ stage: 'REVEALED', profile: { id: a.id } });
    expect(await view(a)).toMatchObject({ stage: 'REVEALED', profile: { id: b.id } });
    expect((await (await a.request('dating/compatibility')).json()).data.latestResult).toEqual({
      matched: 1,
      different: 1,
      declined: 1,
    });

    const another = await f.participant('man');
    const waiting = await enter(outsider);
    sessionIds.push(waiting.sessionId);
    expect(await enter(another)).toMatchObject({ sessionId: waiting.sessionId, turn: 0 });
    const action = {
      action: 'REPORT',
      reason: 'SAFETY',
      sessionId: waiting.sessionId,
      requestId: randomUUIDv7(),
    };
    expect(
      (await (await outsider.request('dating/blind-date', 'POST', action)).json()).data,
    ).toEqual({ stage: 'CLOSED', sessionId: waiting.sessionId });
    expect((await outsider.request('dating/blind-date', 'POST', action)).status).toBe(200);
    expect(await view(another)).toEqual({ stage: 'CLOSED', sessionId: waiting.sessionId });
    expect(await f.db.blindDateReport.count({ where: { sessionId: waiting.sessionId } })).toBe(1);
  } finally {
    await f.db.blindDateSession.deleteMany({ where: { id: { in: sessionIds } } });
    await f.close();
  }
}, 35000);
