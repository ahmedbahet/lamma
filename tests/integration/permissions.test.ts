import { it, expect } from 'vitest';
import { database } from '../../packages/database/src';
import { existsSync } from 'node:fs';
if (existsSync('.env')) process.loadEnvFile('.env');
it('rejects self edges and duplicate concurrent blocks and mutes', async () => {
  const db = database();
  const ids = await db.user.createManyAndReturn({
    data: [{ state: 'ACTIVE' }, { state: 'ACTIVE' }],
  });
  const [ownerId, targetId] = ids.map((u) => u.id) as [string, string];
  try {
    for (const insert of [
      (targetId: string) => db.userBlock.create({ data: { ownerId, targetId } }),
      (targetId: string) => db.userMute.create({ data: { ownerId, targetId } }),
    ]) {
      await expect(insert(ownerId)).rejects.toThrow();
      const writes = await Promise.allSettled([insert(targetId), insert(targetId)]);
      expect(writes.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    }
  } finally {
    await db.userBlock.deleteMany({ where: { ownerId } });
    await db.userMute.deleteMany({ where: { ownerId } });
    await db.user.deleteMany({ where: { id: { in: [ownerId, targetId] } } });
    await db.$disconnect();
  }
});
