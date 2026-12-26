import {phoneIndex} from '../../apps/api/src/auth/phone';
import { expect, it } from 'vitest';
import { randomBytes, randomUUIDv7 } from 'node:crypto';
import { roomAction } from '../../apps/api/src/games/games.repository';
import { fixture } from './profile-fixture';
import { catalog } from './game-fixture';
import { digest } from '../../apps/api/src/auth/challenge.service';
import { publishStream } from '../../apps/worker/src/stream';
import { register } from '../../packages/game-modules/registry';
import { events, gameMetrics } from '../../packages/event-contracts/src';
it('binds a private seat to its anonymous session and claims it once after verified registration', async () => {
  const f = await fixture(),
    c = await catalog(f.db),
    db = f.db;
  const slug = c.definition.slug;
  register({
    id: slug,
    version: '1',
    createInitialState: () => 0,
    validateAction: () => ({ valid: true }),
    applyAction: (s) => s,
    onDeadline: (s) => s,
    getPlayerView: (s) => s,
    getResult: () => null,
  });
  const host = await f.account();
  const base = f.base;
  const bootstrap = await fetch(base + 'auth/bootstrap');
  const cookie = bootstrap.headers.get('set-cookie')!.split(';')[0]!,
    csrf = (await bootstrap.json()).data.csrf;
  const guest = await db.session.findUniqueOrThrow({
    where: { tokenHash: digest(cookie.slice(6)) },
  });
  const post = (path: string, body: unknown) =>
    fetch(base + path, {
      method: 'POST',
      headers: {
        cookie,
        'x-csrf-token': csrf,
        origin: 'http://127.0.0.1:3000',
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  const phone = '+2010' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
  try {
    const room = async (kind: string) =>
      (
        await (
          await host.request('rooms', 'POST', {
            requestId: randomUUIDv7(),
            slug,
            version: '1',
            kind,
            settings: {
              limit: 3,
              rounds: 1,
              timerMs: 5000,
              categories: [],
              difficulty: 'easy',
              chat: false,
              spectators: false,
            },
          })
        ).json()
      ).data;
    const pub = await room('PUBLIC_CASUAL'),
      priv = await room('PRIVATE_CASUAL'),
      path = 'rooms/' + priv.roomId;
    expect((await post('rooms/' + pub.roomId, { op: 'join' })).status).toBe(404);
    expect((await post(path, { op: 'join' })).status).toBe(404);
    const entry = { op: 'join', code: priv.code, nickname: 'نور 7amada' };
    expect((await post('rooms/activity', { op: 'open', code: priv.code })).status).toBe(200);
    expect((await post('rooms/guest', { ...entry, nickname: '<script>' })).status).toBe(400);
    expect((await post('rooms/guest', { ...entry, code: 'z'.repeat(32) })).status).toBe(404);
    expect((await post('rooms/guest', entry)).status).toBe(200);
    const warm = { op: 'warmup', roomId: priv.roomId, option: 'a' };
    await Promise.all([post('rooms/guest', warm), post('rooms/guest', { ...warm, option: 'c' })]);
    const seat = await db.gameRoomMember.findFirstOrThrow({
      where: { roomId: priv.roomId, guestId: guest.id },
    });
    expect(seat.nickname).toBe(entry.nickname);
    expect(['a', 'c']).toContain(seat.warmupAnswer);
    const join = { op: 'join', code: priv.code };
    const seats = await Promise.all(
      [1, 2].map(async () => {
        const response = await (await post(path, join)).json();
        expect(response.error?.code).toBeUndefined();
        return response.data.memberId;
      }),
    );
    const guestView = () => db.$transaction(tx =>
      roomAction(tx, { userId: null, sessionId: guest.id }, priv.roomId, { op: 'view' }),
    );
    expect(await guestView()).toMatchObject({ memberId: seat.id });
    expect(seats[0]).toBeTruthy();
    expect(seats[0]).toBe(seats[1]);
    const metrics = await db.outboxEvent.findMany({
      where: { aggregateId: priv.roomId, eventType: events.gameMetric },
      orderBy: { id: 'asc' },
    });
    expect(metrics.map((m) => m.payload)).toEqual(
      [gameMetrics.created, gameMetrics.opened, gameMetrics.joined, gameMetrics.warmup].map(
        (name) => ({ name }),
      ),
    );
    expect((await post(path, { op: 'ready', ready: true })).ok).toBe(true);
    expect((await post(path, { op: 'start' })).status).toBe(404);
    await expect(
      db.gameRoomMember.create({ data: { roomId: pub.roomId, guestId: guest.id } }),
    ).rejects.toThrow();
    const { id, code } = (
      await (await post('auth/verification/start', { phone, purpose: 'register' })).json()
    ).data;
    await post('auth/verification/mock', { id, code, purpose: 'register' });
    const suffix = randomBytes(5).toString('hex'),
      password = randomBytes(20).toString('hex');
    const response = await post('auth/register', {
      id,
      privateName: 'Private',
      displayName: 'Tester',
      username: 'u' + suffix,
      birthDate: '2000-01-01',
      email: suffix + '@example.test',
      password,
      confirmPassword: password,
      terms: true,
      privacy: true,
      marketing: false,
    });
    expect(response.status).toBe(200);
    const { userId } = await db.authIdentity.findFirstOrThrow({ where: { value: phoneIndex(phone) } });
    await Promise.all([1, 2].map(() => publishStream(db, async () => {}, userId)));
    expect(await db.gameRoomMember.findUnique({ where: { id: seats[0] } })).toMatchObject({
      userId,
      guestId: null,
    });
    await expect(guestView()).rejects.toThrow('NOT_FOUND');
    expect((await post(path, { op: 'view' })).status).toBe(403);
  } finally {
    await c.close();
    await db.gameGuest.deleteMany({ where: { id: guest.id } });
    await db.verificationChallenge.deleteMany({ where: { sessionId: guest.id } });
    await db.session.deleteMany({ where: { id: guest.id } });
    const identity = await db.authIdentity.findFirst({ where: { value: phoneIndex(phone) } });
    if (identity) {
      const where = { userId: identity.userId };
      await db.session.deleteMany({ where });
      await db.consentRecord.deleteMany({ where });
      await db.passwordCredential.deleteMany({ where });
      await db.authIdentity.deleteMany({ where });
      await db.userProfile.deleteMany({ where });
      await db.securityEvent.deleteMany({ where });
      await db.outboxEvent.deleteMany({ where: { aggregateId: identity.userId } });
      await db.user.delete({ where: { id: identity.userId } });
    }
    await f.close();
  }
}, 30000);
