import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { database } from '../../packages/database/src';
if (existsSync('.env')) process.loadEnvFile('.env');
export async function catalog(db: ReturnType<typeof database>, slug = randomUUID().toString()) {
  const definition = await db.gameDefinition.create({ data: { slug, enabled: true } });
  const version = await db.gameVersion.create({
    data: {
      definitionId: definition.id,
      version: '1',
      minPlayers: 2,
      maxPlayers: 4,
      guestsAllowed: true,
    },
  });
  async function close() {
    const configs = await db.gameConfig.findMany({ where: { versionId: version.id } });
    const rooms = await db.gameRoom.findMany({
      where: { configId: { in: configs.map((c) => c.id) } },
    });
    await db.gameMatch.deleteMany({ where: { roomId: { in: rooms.map((r) => r.id) } } });
    await db.gameRoom.deleteMany({ where: { configId: { in: configs.map((c) => c.id) } } });
    await db.gameConfig.deleteMany({ where: { versionId: version.id } });
    await db.questionBank.deleteMany({ where: { definitionId: definition.id } });
    await db.gameVersion.delete({ where: { id: version.id } });
    await db.gameDefinition.delete({ where: { id: definition.id } });
  }
  return { definition, version, close };
}
export async function matchFixture(slug?: string) {
  const db = database(),
    c = await catalog(db, slug);
  const users = await db.user.createManyAndReturn({
    data: [{ state: 'ACTIVE' }, { state: 'ACTIVE' }],
  });
  const config = await db.gameConfig.create({
    data: { versionId: c.version.id, settings: { timerMs: 60000, rounds: 1 } },
  });
  const room = await db.gameRoom.create({
    data: {
      creatorId: users[0]!.id,
      requestId: users[1]!.id,
      configId: config.id,
      kind: 'PRIVATE_CASUAL',
      phase: 'STARTED',
    },
  });
  const players = await db.gameRoomMember.createManyAndReturn({
    data: users.map((u, i) => ({ roomId: room.id, userId: u.id, host: i === 0 })),
  });
  const match = await db.gameMatch.create({ data: { roomId: room.id, seed: 123 } });
  return {
    db,
    ...c,
    room,
    users,
    players,
    match,
    async close() {
      await c.close();
      await db.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
      await db.$disconnect();
    },
  };
}
