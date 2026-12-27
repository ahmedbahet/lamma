import { channel } from 'node:diagnostics_channel';
import { createHash, randomUUIDv7 } from 'node:crypto';
import type { database, Transaction } from '@lamma/database';
import { paymentObservation, type PaymentObservation } from '@lamma/validation';
import { postWalletMovement } from '../economy/wallet.repository';
import { findOwnedOrder } from './payments.repository';
import { grantPlus, recordFailedRenewal, revokePlus } from './subscriptions.repository';
import { enqueuePaymentReceipt } from './receipts.repository';
export { deliverMockReceipts } from './receipts.repository';

type DB = ReturnType<typeof database>;
type Provider = 'mock' | 'paymob';

// Called under the deletion worker's account lock. These references remain personal data.
export async function minimizeDevelopmentBilling(tx: Transaction, userId: string) {
  if (process.env.NODE_ENV === 'production') throw Error('DENIED');
  const orders = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM orders WHERE user_id = ${userId}::uuid ORDER BY id FOR UPDATE
  `;
  const order = { userId };
  const attempt = { order };
  if (await tx.paymentAttempt.count({ where: { order, provider: { not: 'mock' } } }))
    throw Error('DENIED');
  await tx.mockPaymentReceipt.deleteMany({ where: { order } });
  await tx.mockPaymentEvent.deleteMany({ where: { attempt, reconciledAt: { not: null } } });
  // Leave only the required settlement fields until a pending observation is consumed.
  const pending = await tx.mockPaymentEvent.findMany({ where: { attempt, reconciledAt: null } });
  for (const event of pending) {
    const value = event.observation;
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('INVALID_INPUT');
    const { eventId, providerOrderId, transactionId, originalTransactionId, amount, currency, outcome } = value;
    const observation = paymentObservation.parse({
      eventId, providerOrderId, transactionId, originalTransactionId, amount, currency, outcome,
    });
    await tx.mockPaymentEvent.update({ where: { id: event.id }, data: { observation } });
  }
  await tx.subscription.deleteMany({ where: { userId } });
  await tx.rewardClaim.updateMany({ where: { userId }, data: { opponents: null } });
  if (!orders.length && !(await tx.wallet.count({ where: { userId } }))) return;
  // One non-login principal keeps refund routing to the same wallets, without a profile or mapping.
  const ref = await tx.user.create({ data: { state: 'DELETED' }, select: { id: true } });
  await tx.order.updateMany({ where: { userId }, data: { userId: ref.id } });
  await tx.wallet.updateMany({ where: { userId }, data: { userId: ref.id } });
}

export async function settlePayment(db: DB, provider: Provider, raw: PaymentObservation) {
  const event = paymentObservation.parse(raw);
  const outcome = await db.$transaction(
    async (tx) => {
      const matched = await tx.paymentAttempt.findUnique({
        where: { provider_providerOrderId: { provider, providerOrderId: event.providerOrderId } },
        select: { id: true, orderId: true },
      });
      if (!matched) throw Error('NOT_FOUND');
      await lockOrder(tx, matched.orderId);
      const attempt = await tx.paymentAttempt.findUniqueOrThrow({ where: { id: matched.id } });
      const order = await tx.order.findUniqueOrThrow({ where: { id: matched.orderId } });
      const retired = provider === 'mock' && process.env.NODE_ENV !== 'production' &&
        !!(await tx.user.findFirst({ where: { id: order.userId, state: { in: ['DELETED', 'DELETION_PENDING'] } },
          select: { id: true } }));
      if (
        event.currency !== order.currency ||
        (event.outcome !== 'refund' && event.amount !== order.amount)
      ) {
        throw Error('INVALID_INPUT');
      }
      if (
        event.outcome === 'paid' &&
        order.paidAt &&
        attempt.transactionId !== event.transactionId
      ) {
        throw Error('CONFLICT');
      }

      const fingerprint = createHash('sha256').update(JSON.stringify(event)).digest('hex');
      const receiptId = randomUUIDv7();
      const claimed = await tx.$executeRaw`
      INSERT INTO payment_webhooks (id, attempt_id, provider, event_id, fingerprint)
      VALUES (${receiptId}::uuid, ${attempt.id}::uuid, ${provider}, ${event.eventId}, ${fingerprint})
      ON CONFLICT (provider, event_id) DO NOTHING
    `;
      if (!claimed) {
        const receipt = await tx.paymentWebhook.findUniqueOrThrow({
          where: { provider_eventId: { provider, eventId: event.eventId } },
        });
        if (receipt.attemptId !== attempt.id || receipt.fingerprint !== fingerprint) {
          throw Error('IDEMPOTENCY_CONFLICT');
        }
        return;
      }

      if (event.outcome === 'paid' && !order.paidAt) {
        const now = new Date();
        await tx.paymentAttempt.update({
          where: { id: attempt.id },
          data: { transactionId: event.transactionId },
        });
        if (order.creditQuantity) {
          await applyCredits(tx, order.userId, order.id, receiptId, order.creditQuantity);
        } else if (!retired) {
          await grantPlus(tx, order, now);
        }
        await tx.order.update({
          where: { id: order.id },
          data: { status: 'PAID', paidAt: now },
        });
        if (!retired) await enqueuePaymentReceipt(tx, order);
        return 'payment_captured';
      } else if (event.outcome === 'refund' || event.outcome === 'disputed') {
        if (!order.paidAt || event.originalTransactionId !== attempt.transactionId) {
          throw Error('CONFLICT');
        }
        if (event.outcome === 'refund') {
          return applyRefund(tx, order, event, receiptId);
        } else if (order.status !== 'REFUNDED') {
          if (!order.creditQuantity) await revokePlus(tx, order, new Date());
          await tx.order.update({ where: { id: order.id }, data: { status: 'DISPUTED' } });
        }
      } else if (
        order.status === 'PENDING' &&
        (event.outcome === 'failed' || event.outcome === 'canceled')
      ) {
        if (!retired && event.outcome === 'failed' && !order.creditQuantity) {
          await recordFailedRenewal(tx, order, new Date());
        }
        await tx.order.update({
          where: { id: order.id },
          data: { status: event.outcome === 'failed' ? 'FAILED' : 'CANCELED' },
        });
      }
    },
    { timeout: 5000, maxWait: 2000 },
  );
  if (outcome) channel('lamma.business').publish(outcome);
}

async function applyRefund(
  tx: Transaction,
  order: { id: string; userId: string; amount: number; creditQuantity: number; status: string },
  event: PaymentObservation,
  receiptId: string,
) {
  const prior = await tx.refund.findMany({ where: { orderId: order.id } });
  const same = prior.find((refund) => refund.providerRefundId === event.transactionId);
  if (same) {
    if (same.amount !== event.amount) throw Error('IDEMPOTENCY_CONFLICT');
    return;
  }
  const previousAmount = prior.reduce((total, refund) => total + refund.amount, 0);
  const amount = previousAmount + event.amount;
  if (amount > order.amount) throw Error('INVALID_INPUT');
  const refund = await tx.refund.create({
    data: {
      orderId: order.id,
      providerRefundId: event.transactionId,
      amount: event.amount,
      webhookId: receiptId,
    },
  });
  const creditAmount = (value: number) =>
    Number((BigInt(order.creditQuantity) * BigInt(value)) / BigInt(order.amount));
  await applyCredits(
    tx,
    order.userId,
    refund.id,
    receiptId,
    creditAmount(previousAmount) - creditAmount(amount),
  );
  const status =
    amount === order.amount
      ? 'REFUNDED'
      : order.status === 'DISPUTED'
        ? 'DISPUTED'
        : 'PARTIALLY_REFUNDED';
  if (status === 'REFUNDED' && !order.creditQuantity) await revokePlus(tx, order, new Date());
  await tx.order.update({ where: { id: order.id }, data: { status } });
  return 'refund_applied';
}

async function applyCredits(
  tx: Transaction,
  userId: string,
  key: string,
  receiptId: string,
  amount: number,
) {
  if (amount === 0) return;
  await postWalletMovement(tx, userId, {
    currency: 'PURCHASED_CREDITS',
    reason: 'CORRECTION',
    amount,
    sourceEventId: receiptId,
    idempotencyKey: key,
  });
}

async function lockOrder(tx: Transaction, id: string) {
  await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid FOR UPDATE`;
}

export async function recordMockObservation(
  db: DB,
  userId: string,
  orderId: string,
  outcome: 'paid' | 'failed' | 'canceled' | 'refund' | 'disputed',
) {
  return db.$transaction(
    async (tx) => {
      await findOwnedOrder(tx, userId, orderId);
      await lockOrder(tx, orderId);
      const order = await findOwnedOrder(tx, userId, orderId);
      const attempt = await tx.paymentAttempt.findUniqueOrThrow({ where: { orderId } });
      if (attempt.provider !== 'mock') throw Error('CONFLICT');
      const eventId = `${orderId}:${outcome}`;
      const prior = await tx.mockPaymentEvent.findUnique({ where: { eventId } });
      if (prior) return paymentObservation.parse(prior.observation);
      const adjustment = outcome === 'refund' || outcome === 'disputed';
      if (
        adjustment
          ? !attempt.transactionId || order.status === 'REFUNDED'
          : order.status !== 'PENDING'
      ) {
        throw Error('CONFLICT');
      }
      if (!adjustment && (await tx.mockPaymentEvent.count({ where: { attemptId: attempt.id } }))) {
        throw Error('CONFLICT');
      }
      const refunded = order.refunds.reduce((total, refund) => total + refund.amount, 0);
      const event = paymentObservation.parse({
        eventId,
        providerOrderId: attempt.providerOrderId,
        transactionId: adjustment ? eventId : orderId,
        originalTransactionId: adjustment ? attempt.transactionId : undefined,
        amount: outcome === 'refund' ? order.amount - refunded : order.amount,
        currency: order.currency,
        outcome,
      });
      await tx.mockPaymentEvent.create({
        data: { eventId, attemptId: attempt.id, observation: event },
      });
      return event;
    },
    { timeout: 5000, maxWait: 2000 },
  );
}

export async function markMockReconciled(db: DB, eventId: string) {
  const changed = await db.mockPaymentEvent.updateMany({
    where: { eventId, reconciledAt: null },
    data: { reconciledAt: new Date() },
  });
  if (changed.count) channel('lamma.business').publish('mock_reconciled');
  if (process.env.NODE_ENV !== 'production') {
    await db.mockPaymentEvent.deleteMany({
      where: { eventId, reconciledAt: { not: null }, attempt: { order: { user: { state: 'DELETED' } } } },
    });
  }
}

export async function reconcileMockPayments(db: DB) {
  const pending = await db.mockPaymentEvent.findMany({
    where: { reconciledAt: null },
    orderBy: { id: 'asc' },
    take: 50,
    select: { observation: true },
  });
  let failed = false;
  for (const row of pending) {
    try {
      const event = paymentObservation.parse(row.observation);
      await settlePayment(db, 'mock', event);
      await markMockReconciled(db, event.eventId);
    } catch {
      channel('lamma.business').publish('mock_reconcile_failed');
      failed = true;
    }
  }
  if (failed) throw Error('PAYMENT_RECONCILIATION_FAILED');
  return pending.length;
}
