import { randomBytes, randomUUIDv7 } from 'node:crypto';
import { existsSync } from 'node:fs';
import { it, expect } from 'vitest';
import { database } from '../../packages/database/src';
import { review } from '../../apps/api/src/admin/approvals.repository';

if (existsSync('.env')) process.loadEnvFile('.env');
it('applies a privilege change once, denies the duplicate and revokes prior sessions', async () => {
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
    const rejected = both.find((result) => result.status === 'rejected');
    expect(rejected?.reason).toMatchObject({ message: 'DENIED' });
    const [record] = await db.$queryRaw<
      { approver: string }[]
    >`SELECT approver FROM staff_approvals WHERE id=${id}::uuid`;
    expect(record?.approver).toBe(verifier.id);
    expect(await db.staffSession.count({ where: { staffId: target } })).toBe(0);
    expect((await db.staffAccount.findUniqueOrThrow({ where: { id: target } })).role).toBe(
      'analyst',
    );
  } finally {
    await db.$executeRaw`DELETE FROM staff_approvals WHERE id=${id}::uuid`;
    await db.staffAccount.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
}, 120000);

it('requires two authorized staff for a wallet correction, records it once and limits exports to aggregates', async () => {
  const db = database(),
    rollback = Error('ROLLBACK_FIXTURE');
  const first = { id: randomUUIDv7(), role: 'finance' },
    second = { id: randomUUIDv7(), role: 'finance' };
  const owners = [
    { id: randomUUIDv7(), role: 'owner' },
    { id: randomUUIDv7(), role: 'owner' },
  ] as const;
  const id = randomUUIDv7(),
    target = randomUUIDv7();
  try {
    await db.$transaction(
      async (tx) => {
        await tx.staffAccount.createMany({
          data: [first, second, ...owners].map((a) => ({
            ...a,
            enabled: true,
            credentialId: a.id,
            publicKey: randomBytes(32),
          })),
        });
        await tx.user.create({ data: { id: target, state: 'ACTIVE' } });
        await review(tx, first, { id, proposal: { op: 'adjust', target, amount: 12500 } });
        await expect(review(tx, first, { id })).rejects.toThrow('DENIED');
        await expect(review(tx, { id: randomUUIDv7(), role: 'support' }, { id })).rejects.toThrow(
          'DENIED',
        );
        expect(await tx.wallet.count({ where: { userId: target } })).toBe(0);
        await review(tx, second, { id });
        await expect(review(tx, second, { id })).rejects.toThrow('DENIED');
        const wallet = await tx.wallet.findFirstOrThrow({
          where: { userId: target },
          include: { transactions: true },
        });
        expect(wallet.balance).toBe(12500);
        expect(wallet.transactions).toHaveLength(1);
        expect(wallet.transactions[0]).toMatchObject({
          reason: 'CORRECTION',
          idempotencyKey: id,
          sourceEventId: id,
        });
        const exportId = randomUUIDv7();
        await review(tx, owners[0], { id: exportId, proposal: { op: 'export' } });
        await expect(review(tx, second, { id: exportId })).rejects.toThrow('DENIED');
        const rows = await review(tx, owners[1], { id: exportId });
        expect(rows.length).toBeGreaterThan(0);
        expect(
          rows.every((row) => row.key === 'users' && typeof row.value === 'number' && !row.id),
        ).toBe(true);
        throw rollback;
      },
      { timeout: 30000 },
    );
  } catch (err) {
    if (err !== rollback) throw err;
  } finally {
    await db.$disconnect();
  }
}, 60000);
