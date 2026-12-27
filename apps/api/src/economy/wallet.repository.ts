import { channel } from 'node:diagnostics_channel';
import { randomUUIDv7 } from 'node:crypto';
import type { Transaction, WalletCurrency, WalletReason } from '@lamma/database';
import { events } from '@lamma/event-contracts';
import type { PageQuery } from '@lamma/validation';

export async function readBalances(tx: Transaction, userId: string) {
  const rows = await tx.wallet.findMany({
    where: { userId },
    select: { currency: true, balance: true },
  });
  return {
    earnedCoins: rows.find(({ currency }) => currency === 'EARNED_COINS')?.balance ?? 0,
    purchasedCredits: rows.find(({ currency }) => currency === 'PURCHASED_CREDITS')?.balance ?? 0,
  };
}

export async function readWalletHistory(
  tx: Transaction,
  userId: string,
  { cursor, limit }: PageQuery,
) {
  const rows = await tx.walletTransaction.findMany({
    where: { wallet: { userId }, id: cursor ? { lt: cursor } : undefined },
    orderBy: { id: 'desc' },
    take: limit + 1,
    select: { id: true, currency: true, amount: true, reason: true, createdAt: true },
  });
  return {
    items: rows.slice(0, limit).map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    nextCursor: rows.length > limit ? (rows[limit - 1]?.id ?? null) : null,
  };
}

type Movement = {
  currency: WalletCurrency;
  amount: number;
  reason: WalletReason;
  sourceEventId: string;
  idempotencyKey: string;
};

export async function postWalletMovement(tx: Transaction, userId: string, movement: Movement) {
  const { currency, idempotencyKey, amount, reason, sourceEventId } = movement;
  if (!Number.isInteger(amount) || amount === 0) throw Error('INVALID_INPUT');
  if (reason === 'FIXTURE' && process.env.NODE_ENV === 'production') throw Error('DENIED');

  await tx.$executeRaw`
    INSERT INTO wallets (id, user_id, currency)
    VALUES (${randomUUIDv7()}::uuid, ${userId}::uuid, ${currency}::"WalletCurrency")
    ON CONFLICT (user_id, currency) DO NOTHING
  `;
  const [wallet] = await tx.$queryRaw<{ id: string; balance: number }[]>`
    SELECT id, balance FROM wallets
      WHERE user_id = ${userId}::uuid AND currency = ${currency}::"WalletCurrency"
      FOR UPDATE
  `;
  if (!wallet) throw Error('WALLET_NOT_FOUND');

  const prior = await tx.walletTransaction.findUnique({
    where: { walletId_idempotencyKey: { walletId: wallet.id, idempotencyKey } },
  });
  if (prior) {
    if (
      prior.amount !== amount ||
      prior.reason !== reason ||
      prior.sourceEventId !== sourceEventId
    ) {
      throw Error('IDEMPOTENCY_CONFLICT');
    }
    return prior;
  }
  if (wallet.balance + amount < 0) throw Error('INSUFFICIENT_COINS');

  const entry = await tx.walletTransaction.create({ data: { ...movement, walletId: wallet.id } });
  // The AFTER INSERT trigger has run and this transaction still holds the wallet lock.
  // Measure the observed delta only, even if a later step rolls the transaction back.
  const metrics = channel('lamma.business');
  if (metrics.hasSubscribers) {
    const updated = await tx.wallet.findUnique({
      where: { id: wallet.id },
      select: { balance: true },
    });
    metrics.publish(
      updated?.balance === wallet.balance + amount ? 'wallet_delta_match' : 'wallet_delta_mismatch',
    );
  }
  if (process.env.NODE_ENV !== 'production' && reason === 'CORRECTION' &&
      await tx.user.findFirst({ where: { id: userId, state: 'DELETED' }, select: { id: true } }))
    return entry;
  await tx.outboxEvent.create({
    data: {
      eventType: events.walletUpdated,
      aggregateId: userId,
      correlationId: sourceEventId,
      schemaVersion: 1,
      payload: {},
    },
  });
  return entry;
}
