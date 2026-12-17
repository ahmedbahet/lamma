import { randomUUIDv7 } from 'node:crypto';
import type { Transaction, WalletCurrency, WalletReason } from '@lamma/database';
import { events } from '@lamma/event-contracts';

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
