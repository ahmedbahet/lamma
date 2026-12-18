import { randomUUIDv7 } from 'node:crypto';
import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { postWalletMovement } from '../../apps/api/src/economy/wallet.repository';
import { publishStream } from '../../apps/worker/src/stream';
import { database } from '../../packages/database/src';
import { events } from '../../packages/event-contracts/src';

if (existsSync('.env')) process.loadEnvFile('.env');

it('keeps wallets separate, serializes competing debits and reconciles immutable movements', async () => {
  const db = database();
  try {
    // Immutable entries are retained in the disposable integration database.
    const { id } = await db.user.create({ data: { state: 'ACTIVE' } });
    const post = (
      amount: number,
      reason: 'FIXTURE' | 'PURCHASE' | 'CORRECTION',
      currency: 'EARNED_COINS' | 'PURCHASED_CREDITS',
      key = randomUUIDv7(),
    ) =>
      db.$transaction((tx) =>
        postWalletMovement(tx, id, {
          amount,
          reason,
          currency,
          sourceEventId: key,
          idempotencyKey: key,
        }),
      );

    const key = randomUUIDv7();
    const credits = await Promise.all(
      Array.from({ length: 4 }, () => post(10, 'FIXTURE', 'EARNED_COINS', key)),
    );
    const [openingEntry] = credits;
    if (!openingEntry) throw Error('MISSING_LEDGER_ENTRY');
    expect(new Set(credits.map((entry) => entry.id)).size).toBe(1);
    await expect(post(11, 'FIXTURE', 'EARNED_COINS', key)).rejects.toThrow('IDEMPOTENCY_CONFLICT');
    await post(30, 'FIXTURE', 'PURCHASED_CREDITS');
    const attempts = await Promise.allSettled([
      post(-7, 'PURCHASE', 'EARNED_COINS'),
      post(-7, 'PURCHASE', 'EARNED_COINS'),
    ]);
    expect(attempts.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(attempts.filter((result) => result.status === 'rejected')).toMatchObject([
      { reason: { message: 'INSUFFICIENT_COINS' } },
    ]);
    await post(1, 'CORRECTION', 'EARNED_COINS');
    const wallets = await db.wallet.findMany({
      where: { userId: id },
      orderBy: { currency: 'asc' },
      include: { transactions: true },
    });
    expect(wallets.map(({ balance }) => balance)).toEqual([4, 30]);
    for (const wallet of wallets) {
      expect(wallet.transactions.reduce((sum, entry) => sum + entry.amount, 0)).toBe(
        wallet.balance,
      );
    }
    await expect(
      db.walletTransaction.update({ where: { id: openingEntry.id }, data: { amount: 20 } }),
    ).rejects.toThrow(/immutable/);
    await expect(db.walletTransaction.delete({ where: { id: openingEntry.id } })).rejects.toThrow(
      /immutable/,
    );
    const push: string[] = [];
    await publishStream(
      db,
      async (event) => {
        push.push(event.eventType);
      },
      id,
    );
    expect(push).toEqual(Array.from({ length: 4 }, () => events.walletUpdated));
  } finally {
    await db.$disconnect();
  }
}, 25000);
