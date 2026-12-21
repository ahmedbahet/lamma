import { randomBytes, randomUUIDv7 } from 'node:crypto';
import { existsSync } from 'node:fs';
import { it, expect } from 'vitest';
import { database } from '../../packages/database/src';
import { review } from '../../apps/api/src/admin/approvals.repository';
import { dashboard } from '../../apps/api/src/admin/metrics.repository';
if (existsSync('.env')) process.loadEnvFile('.env');
it('applies a privilege change once, revokes prior sessions, and reports aggregates only', async () => {
  const db = database(),
    ids = [randomUUIDv7(), randomUUIDv7(), randomUUIDv7()];
  const requester = { id: ids[0]!, role: 'owner' },
    verifier = { id: ids[1]!, role: 'owner' },
    target = ids[2]!,
    id = randomUUIDv7();
  try {
    await db.staffAccount.createMany({
      data: ids.map((key) => ({
        id: key,
        role: key === target ? 'support' : 'owner',
        enabled: true,
        credentialId: key,
        publicKey: randomBytes(32),
      })),
    });
    await db.staffSession.create({
      data: { hash: randomUUIDv7(), staffId: target, expiresAt: new Date(Date.now() + 60000) },
    });
    await db.$transaction((tx) =>
      review(tx, requester, { id, proposal: { op: 'role', target, role: 'analyst' } }),
    );
    await expect(db.$transaction((tx) => review(tx, requester, { id }))).rejects.toThrow('DENIED');
    const both = await Promise.allSettled(
      [1, 2].map(() => db.$transaction((tx) => review(tx, verifier, { id }))),
    );
    expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await db.staffSession.count({ where: { staffId: target } })).toBe(0);
    expect((await db.staffAccount.findUniqueOrThrow({ where: { id: target } })).role).toBe(
      'analyst',
    );
    const rows = await db.$transaction((tx) => dashboard(tx), { timeout: 30000 });
    expect(rows.some((row) => row.key === 'interactions')).toBe(true);
    expect(rows.every((row) => typeof row.value === 'number' || row.value === '—')).toBe(true);
  } finally {
    await db.$executeRaw`DELETE FROM staff_approvals WHERE id=${id}::uuid`;
    await db.staffAccount.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
}, 120000);
