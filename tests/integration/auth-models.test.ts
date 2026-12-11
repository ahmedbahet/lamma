import { it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { database } from '../../packages/database/src';
if (existsSync('.env')) process.loadEnvFile('.env');

it('allows exactly one concurrent identity and provider receipt', async () => {
  const db = database();
  const messageId = randomUUID();
  const value = messageId + '@example.test';
  const identity = () =>
    db.authIdentity.create({ data: { user: { create: {} }, kind: 'email', value } });
  const receipt = () => db.webhookReceipt.create({ data: { provider: 'fixture', messageId } });
  try {
    for (const create of [identity, receipt]) {
      const results = await Promise.allSettled([create(), create()]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(results.find((r) => r.status === 'rejected')).toMatchObject({
        reason: { code: 'P2002' },
      });
    }
  } finally {
    await db.webhookReceipt.deleteMany({ where: { messageId } });
    const ids = await db.authIdentity.findMany({ where: { value } });
    await db.authIdentity.deleteMany({ where: { value } });
    await db.user.deleteMany({ where: { id: { in: ids.map((row) => row.userId) } } });
    await db.$disconnect();
  }
});
