import { randomUUIDv7 } from 'node:crypto';
import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { projectVerifiedReward } from '../../apps/api/src/economy/rewards.repository';
import { experience } from '../../apps/api/src/economy/xp.repository';
import { database } from '../../packages/database/src';
import { events, gameEvents } from '../../packages/event-contracts/src';

if (existsSync('.env')) process.loadEnvFile('.env');

it('awards persisted gameplay and onboarding once and caps repeated opponents', async () => {
  const db = database();
  try {
    const a = await db.user.create({ data: { state: 'ACTIVE' } });
    const b = await db.user.create({ data: { state: 'ACTIVE' } });
    const definition = await db.gameDefinition.create({
      data: { slug: 'reward-' + randomUUIDv7() },
    });
    const version = await db.gameVersion.create({
      data: { definitionId: definition.id, version: 'test', minPlayers: 2, maxPlayers: 2 },
    });
    const play = async (participation = true) => {
      const config = await db.gameConfig.create({ data: { versionId: version.id, settings: {} } });
      const room = await db.gameRoom.create({
        data: {
          configId: config.id,
          creatorId: a.id,
          requestId: randomUUIDv7(),
          kind: 'PRIVATE_CASUAL',
          phase: 'CLOSED',
        },
      });
      const seatA = await db.gameRoomMember.create({ data: { roomId: room.id, userId: a.id } });
      const seatB = await db.gameRoomMember.create({ data: { roomId: room.id, userId: b.id } });
      const match = await db.gameMatch.create({
        data: { roomId: room.id, phase: 'RESULTS_PERSISTED', seed: 1, stateVersion: 3 },
      });
      await db.gameAction.createMany({
        data: [
          {
            matchId: match.id,
            stateVersion: 1,
            playerId: seatA.id,
            payload: {},
            occurredAt: new Date(),
          },
          ...(participation
            ? [
                {
                  matchId: match.id,
                  stateVersion: 2,
                  playerId: seatB.id,
                  payload: {},
                  occurredAt: new Date(),
                },
              ]
            : []),
        ],
      });
      await db.gameResult.create({
        data: {
          matchId: match.id,
          idempotencyKey: match.id,
          result: { scores: { [seatA.id]: 1, [seatB.id]: 0 } },
        },
      });
      return match.id;
    };
    const publish = async (
      aggregateId: string,
      eventType: string,
      payload: { scope: 'match'; stateVersion: number } | Record<string, never>,
    ) => {
      const row = await db.outboxEvent.create({
        data: {
          aggregateId,
          correlationId: randomUUIDv7(),
          eventType,
          schemaVersion: 1,
          payload,
          publishedAt: new Date(),
        },
      });
      await db.$transaction((tx) =>
        projectVerifiedReward(tx, {
          eventId: row.id,
          occurredAt: row.occurredAt.toISOString(),
          aggregateId: row.aggregateId,
          eventType: row.eventType,
          payload: row.payload,
          correlationId: row.correlationId,
          schemaVersion: row.schemaVersion,
        }),
      );
    };
    const finish = (id: string, stateVersion = 3) =>
      publish(id, gameEvents.finished, { scope: 'match', stateVersion });
    const first = await play();
    await finish(first, 99);
    await finish(await play(false));
    expect(await db.xpEvent.count({ where: { userId: a.id } })).toBe(0);
    await Promise.all([finish(first), finish(first), finish(first)]);
    await finish(await play());
    await finish(await play());
    expect(await db.rewardClaim.count({ where: { userId: a.id } })).toBe(2);
    expect(await db.rewardClaim.count({ where: { userId: b.id } })).toBe(2);
    expect((await experience(db, a.id)).xp).toBe(80);
    expect((await experience(db, b.id)).xp).toBe(40);
    await publish(a.id, events.onboardingCompleted, {});
    expect((await experience(db, a.id)).xp).toBe(80);
    await db.authIdentity.create({
      data: { userId: a.id, kind: 'email', value: a.id + '@example.test', verifiedAt: new Date() },
    });
    await Promise.all([
      publish(a.id, events.onboardingCompleted, {}),
      publish(a.id, events.onboardingCompleted, {}),
    ]);
    expect((await experience(db, a.id)).xp).toBe(180);
    const wallets = await db.wallet.findMany({
      where: { userId: { in: [a.id, b.id] } },
      include: { transactions: true },
    });
    expect(wallets.find(({ userId }) => userId === a.id)?.balance).toBe(45);
    expect(wallets.find(({ userId }) => userId === b.id)?.balance).toBe(10);
    for (const wallet of wallets) {
      expect(wallet.transactions.reduce((sum, row) => sum + row.amount, 0)).toBe(wallet.balance);
    }
  } finally {
    await db.$disconnect();
  }
}, 25000);
