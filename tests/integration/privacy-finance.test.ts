import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { PasswordService } from '../../apps/api/src/auth/password.service';
import { readOrder } from '../../apps/api/src/payments/payments.repository';
import {
  markMockReconciled, reconcileMockPayments, recordMockObservation, settlePayment,
} from '../../apps/api/src/payments/settlement.repository';
import { processPrivacyErasure } from '../../apps/worker/src/privacy-erasure';
import { storage } from '../../packages/config/src/storage';
import { Redis } from '../../apps/game-runtime/src/cache';
import { fixture } from './profile-fixture';

// Immutable ledger rows must only be created in a disposable database.
const local = new URL(process.env.DATABASE_URL!);
it.skipIf(!/^\/lamma_p19_privacy_[a-f0-9]{12}$/.test(local.pathname))(
  'removes optional billing data without changing ledger totals or breaking later reversals', async () => {
    for (const name of ['DATABASE_URL', 'REDIS_URL', 'STORAGE_ENDPOINT']) {
      if (!['localhost', '127.0.0.1'].includes(new URL(process.env[name]!).hostname)) throw Error('Local only');
    }
    if (process.env.NODE_ENV === 'production' || process.env.PAYMENT_PROVIDER !== 'mock') throw Error('Mock only');
    const f = await fixture();
    const { db } = f;
    const cache = new Redis(process.env.REDIS_URL!);
    try {
      const buyer = await f.account();
      const userId = buyer.id;
      const password = 'Synthetic ' + randomUUIDv7();
      const hash = await new PasswordService({ contains: async () => false }).hash(password);
      await db.passwordCredential.create({ data: { userId, hash } });
      const email = randomUUIDv7() + '@example.invalid';
      await db.authIdentity.create({ data: { userId, kind: 'email', value: email, verifiedAt: new Date() } });
      const checkout = await buyer.request('payments/checkout', 'POST', {
        requestId: randomUUIDv7(), product: 'credits_100',
      });
      expect(checkout.status).toBe(200);
      const orderId: string = (await checkout.json()).data.order.id;
      const paid = await recordMockObservation(db, userId, orderId, 'paid');
      await settlePayment(db, 'mock', paid);
      await markMockReconciled(db, paid.eventId);
      await db.mockPaymentReceipt.create({ data: { orderId, subject: buyer.username, body: email } });
      const partial = { ...paid, outcome: 'refund' as const, originalTransactionId: paid.transactionId,
        amount: 1225, eventId: randomUUIDv7(), transactionId: randomUUIDv7() };
      await settlePayment(db, 'mock', partial);
      const remaining = await recordMockObservation(db, userId, orderId, 'refund');
      await db.mockPaymentEvent.update({
        where: { eventId: remaining.eventId }, data: { observation: { ...remaining, email, name: buyer.username } },
      });
      const wallet = await db.wallet.findFirstOrThrow({ where: { userId } });
      const ledger = async () => {
        const { balance, transactions } = await db.wallet.findUniqueOrThrow({
          where: { id: wallet.id }, include: { transactions: { orderBy: { id: 'asc' } } },
        });
        expect(transactions.reduce((sum, row) => sum + row.amount, 0)).toBe(balance);
        const refunds = await db.refund.findMany({ where: { orderId }, orderBy: { id: 'asc' } });
        return { balance, transactions, refunds };
      };
      const before = await ledger();
      expect(before.balance).toBe(75);
      expect(before.refunds.map(row => row.amount)).toEqual([1225]);
      const deletion = await buyer.request('settings/privacy-rights/deletion', 'POST', { password, confirmed: true });
      expect(deletion.status).toBe(200);
      const request = await db.accountDeletionRequest.findUniqueOrThrow({ where: { userId } });
      expect(await processPrivacyErasure(db, storage(), cache, request.eraseAt, request.id)).toBe(true);
      expect(await ledger()).toEqual(before);
      expect(await db.userProfile.count({ where: { userId } })).toBe(0);
      expect(await db.authIdentity.count({ where: { value: email } })).toBe(0);
      expect(await db.mockPaymentReceipt.count({ where: { orderId } })).toBe(0);
      const ref = (await db.order.findUniqueOrThrow({ where: { id: orderId } })).userId;
      expect(ref).not.toBe(userId);
      expect(await db.wallet.findUnique({ where: { id: wallet.id } })).toMatchObject({ userId: ref });
      expect(await db.user.findUnique({ where: { id: ref }, include: { profile: true, identities: true } }))
        .toMatchObject({ state: 'DELETED', profile: null, identities: [] });
      for (const id of [ref, userId]) await expect(readOrder(db, id, orderId)).rejects.toThrow('NOT_FOUND');
      expect(await db.mockPaymentEvent.findMany({ select: { observation: true } })).toEqual([{ observation: remaining }]);
      expect(await reconcileMockPayments(db)).toBe(1);
      await settlePayment(db, 'mock', remaining);
      const after = await ledger();
      expect(after.balance).toBe(0);
      expect(after.transactions.map(row => row.amount)).toEqual([100, -25, -75]);
      expect(after.refunds.reduce((sum, row) => sum + row.amount, 0)).toBe(4900);
      expect(await db.mockPaymentEvent.count()).toBe(0);
      expect(await db.order.findUnique({ where: { id: orderId } })).toMatchObject({ status: 'REFUNDED' });
    } finally {
      cache.disconnect();
      await f.close();
    }
  }, 90000);
