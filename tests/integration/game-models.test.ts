import { it, expect } from 'vitest';
import { matchFixture } from './game-fixture';
it('enforces unique host, match version and reviewed question constraints', async () => {
  const f = await matchFixture();
  try {
    const { db, match } = f;
    await expect(
      db.gameRoomMember.update({ where: { id: f.players[1]!.id }, data: { host: true } }),
    ).rejects.toThrow();
    const writes = await Promise.allSettled(
      [1, 2].map(() =>
        db.gameAction.create({
          data: { matchId: match.id, stateVersion: 1, payload: {}, occurredAt: new Date() },
        }),
      ),
    );
    expect(writes.filter((w) => w.status === 'fulfilled')).toHaveLength(1);
    const data = { definitionId: f.definition.id, category: 'fixture', difficulty: 'easy' };
    expect((await db.questionBank.create({ data })).status).toBe('pending_review');
    await expect(
      db.questionBank.create({ data: { ...data, status: 'approved' } }),
    ).rejects.toThrow();
  } finally {
    await f.close();
  }
}, 20000);
