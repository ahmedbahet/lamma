import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';

it('requires team consent and reserves all four seats in a pairs challenge', async () => {
  const f = await fixture();
  const teamIds: string[] = [];
  let roomId: string | undefined;
  try {
    const [a, b, c, d, outsider] = await Promise.all(Array.from({ length: 5 }, () => f.account()));
    if (!a || !b || !c || !d || !outsider) throw Error('TEST_FIXTURE');
    const teams = 'competition/teams';
    const battles = 'competition/battles';
    const createTeam = async (owner: typeof a, name: string) => {
      const reply = await owner.request(teams, 'POST', { op: 'create', requestId: randomUUIDv7(), name });
      expect(reply.status).toBe(200);
      const { items } = (await reply.json()).data;
      teamIds.push(items[0].id);
      return items[0].id;
    };
    const teamId = await createTeam(a, 'Cairo');
    const opponentTeamId = await createTeam(c, 'Giza');
    expect((await a.request(teams, 'POST', { op: 'invite', teamId, username: b.username })).status).toBe(200);
    expect((await c.request(teams, 'POST', { op: 'invite', teamId: opponentTeamId, username: d.username })).status).toBe(200);
    expect((await outsider.request(teams, 'POST', { op: 'accept', teamId })).status).toBe(404);
    const challenge = { requestId: randomUUIDv7(), mode: 'PAIRS', teamId, opponentTeamId };
    expect((await a.request(battles, 'POST', challenge)).status).toBe(409);
    expect((await b.request(teams, 'POST', { op: 'accept', teamId })).status).toBe(200);
    expect((await d.request(teams, 'POST', { op: 'accept', teamId: opponentTeamId })).status).toBe(200);
    const matched = await a.request(battles, 'POST', challenge);
    expect(matched.status).toBe(200);
    roomId = (await matched.json()).data.roomId;
    expect(roomId).toBeTruthy();
    const replay = await a.request(battles, 'POST', challenge);
    expect((await replay.json()).data.roomId).toBe(roomId);
    const { seats } = await f.db.battleMatch.findUniqueOrThrow({ where: { roomId }, include: { seats: true } });
    expect(seats.map((seat) => seat.side).sort()).toEqual([0, 0, 1, 1]);
    expect((await d.request('rooms/' + roomId)).status).toBe(200);
    expect((await outsider.request('rooms/' + roomId, 'POST', { op: 'join' })).status).toBe(404);
  } finally {
    if (roomId) {
      const { configId } = await f.db.gameRoom.findUniqueOrThrow({ where: { id: roomId } });
      await f.db.battleMatch.delete({ where: { roomId } });
      await f.db.gameRoom.delete({ where: { id: roomId } });
      await f.db.gameConfig.delete({ where: { id: configId } });
    }
    await f.db.team.deleteMany({ where: { id: { in: teamIds } } });
    await f.close();
  }
}, 30000);
