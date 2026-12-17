import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { Runtime } from '../../apps/game-runtime/src/runtime';
import { Redis } from '../../apps/game-runtime/src/cache';
import { gameStream } from '../../apps/worker/src/game-stream';
import type { TournamentAction } from '../../packages/validation/src/tournaments';
import { tournamentView } from '../../packages/validation/src/tournaments';
import { fixture } from './profile-fixture';

it('runs an eight-player single-elimination tournament with six live results and one forfeit', async () => {
  const f = await fixture();
  const redis = new Redis(process.env.REDIS_URL!);
  let clock = Date.now();
  const runtime = new Runtime(f.db, redis, () => clock, 30_000);
  const path = 'competition/tournaments';
  let tournamentId: string | undefined;
  const roomIds = new Set<string>();
  const matchIds = new Set<string>();
  try {
    const owner = await f.account();
    const players = new Map<string, typeof owner>();
    for (let i = 0; i < 8; i++) {
      const player = await f.account();
      players.set(player.id, player);
    }
    const start = Date.now();
    const response = await owner.request(path, 'POST', {
      requestId: randomUUIDv7(), title: 'Cairo final', slug: 'xo', format: 'SINGLE',
      capacity: 8, minRating: 0, seeding: 'REGISTRATION', tieBreak: 'SEED',
      opensAt: new Date(start - 1000).toISOString(),
      closesAt: new Date(start + 120000).toISOString(),
      startsAt: new Date(start + 120000).toISOString(), matchWindow: 5,
    });
    expect(response.status).toBe(200);
    const initial = tournamentView.parse((await response.json()).data);
    tournamentId = initial.id;
    const endpoint = path + '/' + initial.id;
    const perform = async (user: typeof owner, input: TournamentAction) => {
      const result = await user.request(endpoint, 'POST', input);
      expect(result.status, input.op).toBe(200);
      return tournamentView.parse((await result.json()).data);
    };
    const first = players.values().next().value!;
    expect((await first.request(endpoint)).status).toBe(404);
    await perform(owner, { op: 'publish' });
    await perform(owner, { op: 'open' });
    for (const player of players.values()) await perform(player, { op: 'register' });
    await perform(owner, { op: 'close' });
    await perform(owner, { op: 'seed' });
    await f.db.tournament.update({
      where: { id: initial.id },
      data: { closesAt: new Date(start - 500), startsAt: new Date(start - 250) },
    });
    await perform(owner, { op: 'activate' });
    const entries = await f.db.tournamentEntry.findMany({ where: { tournamentId: initial.id } });
    const userFor = (entryId: string) => {
      const player = players.get(entries.find(({ id }) => id === entryId)?.userId ?? '');
      if (!player) throw Error('MISSING_PLAYER');
      return player;
    };
    let didForfeit = false;
    for (let round = 1; round <= 3; round++) {
      const current = tournamentView.parse((await (await owner.request(endpoint)).json()).data);
      const matches = current.matches.filter((match) => match.round === round);
      expect(matches).toHaveLength(8 / 2 ** round);
      for (const match of matches) {
        const a = userFor(match.entryA), b = userFor(match.entryB);
        if (!didForfeit) {
          await perform(b, { op: 'forfeit', matchId: match.id });
          didForfeit = true;
          continue;
        }
        const state = await perform(a, { op: 'play', matchId: match.id });
        const roomId = state.matches.find(({ id }) => id === match.id)?.roomId;
        if (!roomId) throw Error('MISSING_TOURNAMENT_ROOM');
        roomIds.add(roomId);
        const pathRoom = 'rooms/' + roomId;
        const seats = await f.db.gameRoomMember.findMany({ where: { roomId }, orderBy: { id: 'asc' } });
        const host = seats.find((seat) => seat.host);
        const starter = players.get(host?.userId ?? '');
        if (!starter) throw Error('MISSING_HOST');
        expect((await owner.request(pathRoom)).status).toBe(404);
        for (const user of [a, b]) {
          expect((await user.request(pathRoom, 'POST', { op: 'ready', ready: true })).status).toBe(200);
        }
        const opened = await starter.request(pathRoom, 'POST', { op: 'start' });
        expect(opened.status).toBe(200);
        const { matchId } = (await opened.json()).data;
        matchIds.add(matchId);
        expect(await runtime.acquire(matchId)).toBe(true);
        clock += 3000;
        let frame = await runtime.advance(matchId);
        const favorite = userFor(match.seedA < match.seedB ? match.entryA : match.entryB);
        const cells = seats[0]?.userId === favorite.id ? [0, 3, 1, 4, 2] : [3, 0, 4, 1, 8, 2];
        for (const [i, cell] of cells.entries()) {
          frame = await runtime.advance(matchId, {
            playerId: seats[i % 2]!.id, actionId: randomUUIDv7(),
            stateVersion: frame.stateVersion, action: { cell },
          });
        }
        await runtime.advance(matchId);
        await runtime.advance(matchId);
        clock += 1500;
        await runtime.advance(matchId);
        expect(await runtime.persist(matchId)).toBe(true);
        const stream = gameStream(f.db, process.env.REDIS_URL!, matchId);
        try { await stream.poll(); } finally { await stream.close(); }
      }
    }
    const final = tournamentView.parse((await (await owner.request(endpoint)).json()).data);
    expect(final.status).toBe('COMPLETED');
    expect(final.champion).toBe(1);
    expect(final.matches.map(({ outcome }) => outcome).sort()).toEqual(['FORFEIT', ...Array(6).fill('PLAYED')]);
    const decider = final.matches.at(-1)!;
    const player = userFor(decider.entryB);
    const dispute = { op: 'dispute', matchId: decider.id, requestId: randomUUIDv7(), reason: 'Synthetic appeal' } as const;
    const opened = await perform(player, dispute);
    const corrected = {
      op: 'review', matchId: decider.id, requestId: randomUUIDv7(), disputeId: opened.disputes[0]!.id,
      winnerId: decider.entryB, reason: 'Synthetic official correction',
    } as const;
    expect((await owner.request(endpoint, 'POST', corrected)).status).toBe(403);
    const session = await f.db.session.findFirstOrThrow({ where: { userId: owner.id, revokedAt: null } });
    await f.db.tournamentReviewGrant.create({
      data: { tournamentId: initial.id, sessionId: session.id, mfaAt: new Date() },
    });
    const revised = await perform(owner, corrected);
    expect(revised.champion).toBe(decider.seedB);
    await perform(owner, corrected);
    expect(await f.db.auditLog.count({ where: { resourceId: decider.id, action: 'tournament.result.corrected' } })).toBe(1);
  } finally {
    await runtime.close();
    redis.disconnect();
    if (tournamentId) {
      const matches = await f.db.tournamentMatch.findMany({ where: { tournamentId } });
      const resourceId = { in: matches.map(({ id }) => id) };
      await f.db.auditLog.deleteMany({ where: { resourceId } });
      await f.db.competitiveDispute.deleteMany({ where: { matchId: resourceId } });
      await f.db.tournament.update({ where: { id: tournamentId }, data: { championEntryId: null } });
      await f.db.tournamentBracket.deleteMany({ where: { tournamentId } });
      await f.db.tournament.delete({ where: { id: tournamentId } });
    }
    await f.db.outboxEvent.deleteMany({ where: { aggregateId: { in: [...matchIds, ...roomIds] } } });
    await f.db.gameAnalytics.deleteMany({ where: { roomId: { in: [...roomIds] } } });
    await f.db.gameMatch.deleteMany({ where: { roomId: { in: [...roomIds] } } });
    for (const roomId of roomIds) {
      const room = await f.db.gameRoom.findUniqueOrThrow({ where: { id: roomId } });
      await f.db.gameRoom.delete({ where: { id: roomId } });
      await f.db.gameConfig.delete({ where: { id: room.configId } });
    }
    await f.close();
  }
}, 60000);
