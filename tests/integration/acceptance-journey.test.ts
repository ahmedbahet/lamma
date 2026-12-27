import { randomBytes, randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { digest } from '../../apps/api/src/auth/challenge.service';
import { Runtime } from '../../apps/game-runtime/src/runtime';
import { Redis } from '../../apps/game-runtime/src/cache';
import { gameStream } from '../../apps/worker/src/game-stream';
import { publishStream } from '../../apps/worker/src/stream';
import { fixture } from './profile-fixture';

type Request = (path: string, method?: string, body?: unknown) => Promise<Response>;

async function send(request: Request, path: string, body?: unknown) {
  const response = await request(path, body === undefined ? 'GET' : 'POST', body);
  const result = await response.json();
  expect(response.status, path.split('/')[0] + ' ' + (result.error?.code ?? '')).toBe(200);
  return result.data;
}

it('carries a guest result through signup, friendship, chat, a rewarded duel and a friends story', async () => {
  for (const key of ['DATABASE_URL', 'REDIS_URL']) {
    expect(['localhost', '127.0.0.1']).toContain(new URL(process.env[key]!).hostname);
  }
  expect(process.env.NODE_ENV).toBe('test');
  expect(process.env.VERIFICATION_PROVIDER).toBe('mock');
  const f = await fixture();
  const { db } = f;
  const redis = new Redis(process.env.REDIS_URL!);
  let now = Date.now();
  const runtime = new Runtime(db, redis, () => now, 60000);
  let cookie = '';
  let csrf = '';
  const request: Request = async (path, method, body) => {
    const response = await fetch(f.base + path, {
      method,
      headers: {
        cookie, origin: 'http://127.0.0.1:3000', 'x-csrf-token': csrf,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    return response;
  };
  const session = (value: string) => db.session.findUniqueOrThrow({
    where: { tokenHash: digest(value.slice('lamma='.length)) },
    select: { id: true, userId: true },
  });
  try {
    const host = await f.account();
    const hostSession = await session(host.cookie);
    const invite = await send(host.request, 'rooms', {
      requestId: randomUUIDv7(), slug: 'xo', version: '1', kind: 'PRIVATE_CASUAL',
      settings: {
        limit: 2, rounds: 1, timerMs: 60000, categories: [],
        difficulty: 'easy', chat: false, spectators: false,
      },
    });
    csrf = (await send(request, 'auth/bootstrap')).csrf;
    const guest = await session(cookie);
    expect(guest.userId).toBeNull();
    await send(request, 'rooms/activity', { op: 'open', code: invite.code });
    await send(request, 'rooms/guest', { op: 'join', code: invite.code, nickname: 'نور' });
    await send(request, 'rooms/guest', { op: 'warmup', roomId: invite.roomId, option: 'a' });
    const seat = await db.gameRoomMember.findFirstOrThrow({
      where: { roomId: invite.roomId, guestId: guest.id },
    });

    async function play(roomId: string, creator: Request, player: typeof guest) {
      const path = 'rooms/' + roomId;
      for (const actor of [host.request, request]) await send(actor, path, { op: 'ready', ready: true });
      const { matchId } = await send(creator, path, { op: 'start' });
      const seats = await db.gameRoomMember.findMany({
        where: { roomId, leftAt: null }, orderBy: { id: 'asc' },
      });
      expect(seats).toHaveLength(2);
      expect(await runtime.acquire(matchId)).toBe(true);
      now += 3000;
      let frame = await runtime.advance(matchId);
      for (const [index, cell] of [0, 3, 1, 4, 2].entries()) {
        const member = seats[index % 2]!;
        const actor = member.userId === host.id ? hostSession : player;
        now++;
        frame = await runtime.advance(matchId, {
          playerId: member.id, actionId: randomUUIDv7(), stateVersion: frame.stateVersion,
          action: { cell },
        }, actor.id);
      }
      for (const phase of ['ROUND_RESOLVING', 'ROUND_RESULTS', 'MATCH_FINISHED']) {
        now = frame.deadline!;
        frame = await runtime.advance(matchId);
        expect(frame.phase).toBe(phase);
      }
      expect(await runtime.persist(matchId)).toBe(true);
      const stream = gameStream(db, process.env.REDIS_URL!, matchId);
      try {
        await stream.poll();
      } finally {
        await stream.close();
      }
      return db.gameResult.findUniqueOrThrow({ where: { matchId } });
    }

    const prior = await play(invite.roomId, host.request, guest);
    const phone = '+2010' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
    const purpose = 'register';
    const { id, code } = await send(request, 'auth/verification/start', { phone, purpose });
    await send(request, 'auth/verification/mock', { id, code, purpose });
    await send(request, 'auth/verification/complete', { id, purpose });
    const suffix = randomBytes(6).toString('hex');
    const password = randomBytes(24).toString('hex');
    await send(request, 'auth/register', {
      id, privateName: 'Private', displayName: 'نور', username: 'u' + suffix,
      birthDate: '2000-01-01', email: suffix + '@example.test', password,
      confirmPassword: password, terms: true, privacy: true, marketing: false,
    });
    csrf = (await send(request, 'auth/bootstrap')).csrf;
    const member = await session(cookie);
    expect(member.id).not.toBe(guest.id);
    if (!member.userId) throw Error('Missing registered account');
    const userId = member.userId;
    await publishStream(db, async () => {}, userId);
    expect(await db.gameRoomMember.findUnique({ where: { id: seat.id } })).toMatchObject({
      userId, guestId: null, warmupAnswer: 'a',
    });
    expect((await send(request, 'matches/history')).items).toMatchObject([
      { id: prior.matchId, slug: 'xo', score: 0 },
    ]);

    const friendship = await send(request, 'friendships/requests', {
      requestId: randomUUIDv7(), userId: host.id,
    });
    await send(host.request, 'friendships/requests/' + friendship.id, { action: 'accept' });
    const chat = await send(request, 'chats/direct', { userId: host.id });
    const timeline = 'chats/' + chat.id + '/messages';
    const text = 'نلعب تاني؟';
    await send(request, timeline, { clientId: randomUUIDv7(), text });
    expect((await send(host.request, timeline)).items).toMatchObject([{ text }]);

    const duel = await send(request, 'competition/battles', {
      mode: 'DUEL', requestId: randomUUIDv7(), opponent: host.username,
    });
    await send(host.request, 'rooms/' + duel.roomId);
    const result = await play(duel.roomId, request, member);
    const claim = await db.rewardClaim.findUniqueOrThrow({
      where: { userId_sourceId: { userId, sourceId: result.id } },
    });
    expect(claim.ruleCode).toBe('GAME_WIN');
    expect(claim.coins).toBeGreaterThan(0);
    expect((await send(request, 'economy/wallet/balances')).earnedCoins).toBe(claim.coins);
    const story = await send(request, 'stories', {
      clientId: randomUUIDv7(), audience: 'FRIENDS', text: 'فوز جديد في إكس أو',
    });
    await send(host.request, 'stories/' + story.id);
    const outsider = await f.account();
    expect((await outsider.request('stories/' + story.id)).status).toBe(404);
  } finally {
    await runtime.close();
    redis.disconnect();
    // Immutable ledger rows belong to the disposable test database.
    await f.stopForRestore();
  }
}, 90000);
