import { it, expect } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes, randomUUIDv7 } from 'node:crypto';
import { createServer } from 'node:net';
import { matchFixture } from './game-fixture';
import { Redis } from '../../apps/game-runtime/src/cache';
import { commandChannel, gameEvents } from '../../packages/event-contracts/src';
import { counter } from '../../packages/game-modules/test-counter';
import { submit, initialize, tick } from '../../packages/game-engine/src';
it('kills the actual runtime mid-round and recovers the same frame from snapshot plus actions', async () => {
  const f = await matchFixture(counter.id),
    { db } = f,
    matchId = f.match.id;
  const cache = new Redis(process.env.REDIS_URL!);
  const portProbe = createServer().listen(0, '127.0.0.1');
  await once(portProbe, 'listening');
  const addr = portProbe.address();
  if (!addr || typeof addr === 'string') throw Error();
  const port = addr.port;
  await new Promise<void>((resolve) => portProbe.close(() => resolve()));
  const players = f.players.sort((a, b) => (a.id < b.id ? -1 : 1));
  const sessions = await Promise.all(
    players.map((p) =>
      db.session.create({
        data: {
          userId: p.userId,
          deviceHash: randomBytes(16).toString('hex'),
          tokenHash: randomBytes(32).toString('hex'),
          expiresAt: new Date(Date.now() + 600000),
        },
      }),
    ),
  );
  let child: ChildProcess | undefined;
  const match = () => db.gameMatch.findUniqueOrThrow({ where: { id: matchId } });
  const wait = { timeout: 20000, interval: 100 };
  async function start(fence: number) {
    child = spawn(
      process.execPath,
      [
        '--import',
        'tsx',
        '--import',
        './tests/integration/fixtures/counter-preload.mjs',
        'apps/game-runtime/src/main.ts',
      ],
      {
        windowsHide: true,
        stdio: ['ignore', 'ignore', 'inherit'],
        env: { ...process.env, GAME_RUNTIME_PORT: String(port) },
      },
    );
    await expect
      .poll(async () => {
        if (child?.exitCode != null) throw Error('Runtime exited');
        const row = await match();
        return row.fence >= fence && row.phase === 'ROUND_ACTIVE';
      }, wait)
      .toBe(true);
    expect((await fetch('http://127.0.0.1:' + port + '/health')).ok).toBe(true);
  }
  async function kill() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exit = once(child, 'exit');
      child.kill('SIGKILL');
      await exit;
    }
  }
  try {
    await start(1);
    const init = await db.gameSnapshot.findFirstOrThrow({ where: { matchId, stateVersion: 0 } });
    const startTime = (init.frame as { deadline: number }).deadline - 3000;
    const initial = initialize(
      counter,
      { rounds: 1, timerMs: 60000 },
      players.map((p) => ({ id: p.id })),
      123,
      () => startTime,
    );
    const first = await db.gameAction.findFirstOrThrow({ where: { matchId, stateVersion: 1 } });
    let reference = tick(counter, initial, () => first.occurredAt.getTime());
    for (let i = 0; i < 9; i++) {
      if (i === 5) {
        expect((await match()).stateVersion).toBe(6);
        expect(
          (
            await db.gameSnapshot.findFirstOrThrow({
              where: { matchId },
              orderBy: { stateVersion: 'desc' },
            })
          ).stateVersion,
        ).toBe(5);
        await kill();
        await start(2);
        expect((await match()).stateVersion).toBe(6);
      }
      const eventId = randomUUIDv7(),
        payload = { stateVersion: i + 1, action: { op: 'increment' } };
      const event = {
        eventId,
        eventType: gameEvents.submit,
        aggregateId: matchId,
        schemaVersion: 1,
        occurredAt: new Date().toISOString(),
        correlationId: randomUUIDv7(),
        payload,
      };
      await cache.publish(
        commandChannel,
        JSON.stringify({ event, sessionId: sessions[i % 2]!.id }),
      );
      await expect
        .poll(async () => (await match()).stateVersion, { timeout: 5000, interval: 50 })
        .toBe(i + 2);
      reference = submit(
        counter,
        reference,
        { ...payload, actionId: eventId, playerId: players[i % 2]!.id },
        new Set(),
        () => startTime + 4000,
      );
    }
    expect(
      (await db.gameSnapshot.findFirstOrThrow({ where: { matchId, stateVersion: 10 } })).frame,
    ).toEqual(reference);
  } finally {
    await kill();
    cache.disconnect();
    await db.session.deleteMany({ where: { id: { in: sessions.map((s) => s.id) } } });
    await f.close();
  }
}, 65000);
