import { randomBytes, randomUUIDv7 } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { createApi } from '../../apps/api/src/main';
import { digest } from '../../apps/api/src/auth/challenge.service';
import { PaymentsService } from '../../apps/api/src/payments/payments.service';
import { readPlus } from '../../apps/api/src/payments/subscriptions.repository';
import {
  deliverMockReceipts,
  reconcileMockPayments,
  recordMockObservation,
} from '../../apps/api/src/payments/settlement.repository';
import { database } from '../../packages/database/src';
import {
  billingView,
  checkoutSession,
  paymentOrder,
  paymentOrders,
  plusStats,
} from '../../packages/validation/src';

// Actions provisions a disposable Compose environment before running integration tests.
if (process.env.GITHUB_ACTIONS === 'true' && !process.env.DATABASE_URL) process.loadEnvFile();

async function paymentFixture() {
  const db = database();
  const app = await createApi();
  await app.listen(0, '127.0.0.1');
  const base = (await app.getUrl()) + '/api/v1/';
  const users: string[] = [];
  async function account() {
    const token = randomBytes(32).toString('base64url');
    const user = await db.user.create({
      data: {
        state: 'ACTIVE',
        sessions: {
          create: {
            tokenHash: digest(token),
            deviceHash: digest(token + 'device'),
            expiresAt: new Date(Date.now() + 600_000),
          },
        },
      },
    });
    users.push(user.id);
    const cookie = 'lamma=' + token;
    const csrf = (await (await fetch(base + 'auth/bootstrap', { headers: { cookie } })).json()).data
      .csrf;
    const request = (path: string, method = 'GET', body?: unknown) =>
      fetch(base + path, {
        method,
        headers: {
          cookie,
          origin: 'http://127.0.0.1:3000',
          'x-csrf-token': csrf,
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    return { id: user.id, request };
  }

  return {
    db,
    account,
    base,
    async webhook(
      observation: Parameters<ReturnType<PaymentsService['mockProvider']>['sign']>[0],
      invalid = false,
    ) {
      const provider = app.get(PaymentsService).mockProvider();
      const { body, signature } = provider.sign(observation);
      return fetch(base + 'webhooks/mock-payments', {
        method: 'POST',
        body: body.toString(),
        headers: {
          'content-type': 'application/json',
          'x-mock-signature': invalid ? '0'.repeat(64) : signature,
        },
      });
    },
    async close() {
      await app.close();
      try {
        const userId = { in: users };
        const attempt = { order: { userId } };
        await db.mockPaymentReceipt.deleteMany({ where: { order: { userId } } });
        await db.refund.deleteMany({ where: { order: { userId } } });
        await db.mockPaymentEvent.deleteMany({ where: { attempt } });
        await db.paymentWebhook.deleteMany({ where: { attempt } });
        await db.paymentAttempt.deleteMany({ where: { order: { userId } } });
        await db.subscription.deleteMany({ where: { userId } });
        await db.order.deleteMany({ where: { userId } });
        await db.outboxEvent.deleteMany({ where: { aggregateId: userId } });
        await db.session.deleteMany({ where: { userId } });
        await db.authIdentity.deleteMany({ where: { userId } });
        await db.user.deleteMany({ where: { id: userId } });
      } finally {
        await db.$disconnect();
      }
    },
  };
}

it('prices checkout on the server, deduplicates parallel requests and keeps returns read-only', async () => {
  const f = await paymentFixture();
  try {
    const buyer = await f.account();
    const outsider = await f.account();
    const input = { product: 'credits_100', requestId: randomUUIDv7() };
    const buy = (body: unknown) => buyer.request('payments/checkout', 'POST', body);
    expect((await buy({ ...input, amount: 1 })).status).toBe(400);
    const parallel = await Promise.all([buy(input), buy(input)]);
    expect(parallel.map(({ status }) => status)).toEqual([200, 200]);
    const sessions = await Promise.all(
      parallel.map(async (res) => checkoutSession.parse((await res.json()).data)),
    );
    const first = sessions[0];
    if (!first) throw Error('MISSING_CHECKOUT');
    expect(sessions[1]).toEqual(first);
    const { order, checkoutUrl } = first;
    expect(order).toMatchObject({ amount: 4900, currency: 'EGP', status: 'PENDING' });
    expect(checkoutUrl).toContain('/checkout?mockOrder=' + order.id);
    expect((await buy({ ...input, product: 'plus_monthly' })).status).toBe(409);
    expect(await f.db.paymentAttempt.count({ where: { orderId: order.id } })).toBe(1);
    const path = 'payments/orders/' + order.id;
    expect((await outsider.request(path)).status).toBe(404);
    const forged = await buyer.request(path + '?success=true&paid=true&amount_cents=4900');
    expect(paymentOrder.parse((await forged.json()).data)).toEqual(order);
    const history = await buyer.request('payments/orders');
    expect(paymentOrders.parse((await history.json()).data).items).toEqual([order]);
    expect(await f.db.wallet.count({ where: { userId: buyer.id } })).toBe(0);
  } finally {
    await f.close();
  }
}, 25_000);

it('closes payment routes with the feature flag off and leaves basic discovery available', async () => {
  vi.stubEnv('PAYMENTS_ENABLED', 'false');
  try {
    const f = await paymentFixture();
    try {
      const buyer = await f.account();
      for (const path of ['catalog', 'orders', 'billing', 'billing/stats']) {
        expect((await buyer.request('payments/' + path)).status).toBe(404);
      }
      expect(
        (
          await buyer.request('payments/checkout', 'POST', {
            product: 'plus_monthly',
            requestId: randomUUIDv7(),
          })
        ).status,
      ).toBe(404);
      const webhook = await fetch(f.base + 'webhooks/mock-payments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
      expect(webhook.status).toBe(404);
      expect((await buyer.request('discover/users')).status).toBe(200);
      expect((await buyer.request('discover/users?minMutualFriends=1')).status).toBe(403);
    } finally {
      await f.close();
    }
  } finally {
    vi.unstubAllEnvs();
  }
}, 25_000);

it('captures one bilingual mock email for a verified recipient after payment', async () => {
  const f = await paymentFixture();
  try {
    const buyer = await f.account();
    await f.db.authIdentity.create({
      data: {
        userId: buyer.id,
        kind: 'email',
        value: buyer.id + '@example.test',
        verifiedAt: new Date(),
      },
    });
    const checked = await buyer.request('payments/checkout', 'POST', {
      product: 'credits_100',
      requestId: randomUUIDv7(),
    });
    const { order } = checkoutSession.parse((await checked.json()).data);
    const path = 'payments/orders/' + order.id;
    expect((await buyer.request(path + '/mock', 'POST', { outcome: 'paid' })).status).toBe(200);
    expect(await f.db.mockPaymentReceipt.count({ where: { orderId: order.id } })).toBe(0);
    await Promise.all([deliverMockReceipts(f.db), deliverMockReceipts(f.db)]);
    const receipt = await f.db.mockPaymentReceipt.findUniqueOrThrow({
      where: { orderId: order.id },
    });
    expect(receipt.subject).toContain('Lamma payment receipt');
    expect(receipt.subject).toContain('إيصال دفع لمّة');
    expect(receipt.body).toContain(order.id);
    expect(receipt.body).not.toContain('@example.test');
    expect((await buyer.request(path + '/mock', 'POST', { outcome: 'paid' })).status).toBe(200);
    expect(await f.db.mockPaymentReceipt.count({ where: { orderId: order.id } })).toBe(1);
    expect(
      paymentOrder.parse((await (await buyer.request(path)).json()).data).receiptIssuedAt,
    ).toEqual(receipt.issuedAt.toISOString());
  } finally {
    await f.close();
  }
}, 25_000);

it('grants Plus via paid orders, extends paid coverage, records renewal choices and revokes refunded terms', async () => {
  const f = await paymentFixture();
  try {
    const buyer = await f.account();
    const outsider = await f.account();
    const billing = async () =>
      billingView.parse((await (await buyer.request('payments/billing')).json()).data);
    async function order(product: 'plus_monthly' | 'plus_annual', outcome: 'paid' | 'failed') {
      const created = await buyer.request('payments/checkout', 'POST', {
        product,
        requestId: randomUUIDv7(),
      });
      const { order } = checkoutSession.parse((await created.json()).data);
      const response = await buyer.request('payments/orders/' + order.id + '/mock', 'POST', {
        outcome,
      });
      expect(response.status).toBe(200);
      return paymentOrder.parse((await response.json()).data);
    }
    expect(await billing()).toMatchObject({ status: 'FREE', benefits: [] });
    expect((await buyer.request('discover/users?minMutualFriends=1')).status).toBe(403);
    expect((await buyer.request('discover/users')).status).toBe(200);
    expect((await buyer.request('payments/billing/stats')).status).toBe(403);

    const initial = await order('plus_monthly', 'paid');
    expect((await billing()).benefits).toContain('advanced_discovery_filters');
    expect((await buyer.request('discover/users?minMutualFriends=1')).status).toBe(200);
    expect((await outsider.request('discover/users?minMutualFriends=1')).status).toBe(403);
    expect((await outsider.request('discover/users')).status).toBe(200);
    const stats = await buyer.request('payments/billing/stats');
    expect(plusStats.parse((await stats.json()).data).ratedMatches).toBe(0);
    expect(
      billingView.parse(
        (
          await (
            await buyer.request('payments/billing/appearance', 'POST', { enabled: true })
          ).json()
        ).data,
      ).appearance,
    ).toBe(true);

    const renewed = await order('plus_annual', 'paid');
    const term = await f.db.plusGrant.findUniqueOrThrow({ where: { orderId: initial.id } });
    const renewal = await f.db.plusGrant.findUniqueOrThrow({ where: { orderId: renewed.id } });
    expect(renewal.startsAt).toEqual(term.endsAt);
    expect(renewal.endsAt.getUTCFullYear()).toBe(renewal.startsAt.getUTCFullYear() + 1);
    const cancel = { enabled: false, requestId: randomUUIDv7() };
    const changed = await Promise.all([
      buyer.request('payments/billing/renewal', 'POST', cancel),
      buyer.request('payments/billing/renewal', 'POST', cancel),
    ]);
    expect(changed.map(({ status }) => status)).toEqual([200, 200]);
    expect(await billing()).toMatchObject({ status: 'ACTIVE', renews: false });
    expect(
      await f.db.subscriptionEvent.count({
        where: { subscription: { userId: buyer.id }, kind: 'CANCELED' },
      }),
    ).toBe(1);
    expect(
      (await buyer.request('payments/billing/renewal', 'POST', { ...cancel, enabled: true }))
        .status,
    ).toBe(409);
    expect(
      (
        await buyer.request('payments/billing/renewal', 'POST', {
          enabled: true,
          requestId: randomUUIDv7(),
        })
      ).status,
    ).toBe(200);

    const returned = await buyer.request('payments/orders/' + renewed.id + '/mock', 'POST', {
      outcome: 'refund',
    });
    expect(paymentOrder.parse((await returned.json()).data).status).toBe('REFUNDED');
    expect(await billing()).toMatchObject({ status: 'ACTIVE', appearance: true });
    const failed = await order('plus_annual', 'failed');
    expect(failed.status).toBe('FAILED');
    // Advance the persisted failure timestamp to the end of the paid coverage.
    await f.db.subscription.update({
      where: { userId: buyer.id },
      data: { renewalFailedAt: new Date(term.endsAt.getTime() - 60_000) },
    });
    expect(await readPlus(f.db, buyer.id, new Date(term.endsAt.getTime() + 60_000))).toMatchObject({
      status: 'GRACE',
      appearance: true,
    });
    expect(
      await readPlus(f.db, buyer.id, new Date(term.endsAt.getTime() + 4 * 86_400_000)),
    ).toMatchObject({
      status: 'EXPIRED',
      benefits: [],
    });
    await buyer.request('payments/orders/' + initial.id + '/mock', 'POST', { outcome: 'refund' });
    expect(await billing()).toMatchObject({ status: 'EXPIRED', benefits: [], appearance: false });
    expect((await buyer.request('discover/users?minMutualFriends=1')).status).toBe(403);
    expect((await buyer.request('discover/users')).status).toBe(200);
  } finally {
    await f.close();
  }
}, 25_000);

it('applies signed callbacks once, reconciles a lost callback and compensates partial and full refunds', async () => {
  const f = await paymentFixture();
  try {
    const buyer = await f.account();
    const other = await f.account();
    async function checkout() {
      const res = await buyer.request('payments/checkout', 'POST', {
        product: 'credits_100',
        requestId: randomUUIDv7(),
      });
      return checkoutSession.parse((await res.json()).data).order;
    }
    const order = await checkout();
    const path = 'payments/orders/' + order.id + '/mock';
    expect((await other.request(path, 'POST', { outcome: 'paid' })).status).toBe(404);
    const event = {
      eventId: order.id + ':paid',
      providerOrderId: order.id,
      transactionId: order.id,
      outcome: 'paid',
      amount: order.amount,
      currency: order.currency,
    } as const;
    expect((await f.webhook(event, true)).status).toBe(403);
    expect((await f.webhook({ ...event, amount: order.amount - 1 })).status).toBe(400);
    expect(await recordMockObservation(f.db, buyer.id, order.id, 'paid')).toMatchObject(event);
    const deliveries = await Promise.all([
      buyer.request(path, 'POST', { outcome: 'paid' }),
      f.webhook(event),
      f.webhook(event),
    ]);
    expect(deliveries.map(({ status }) => status)).toEqual([200, 200, 200]);
    const wallet = () =>
      f.db.wallet.findUniqueOrThrow({
        where: { userId_currency: { userId: buyer.id, currency: 'PURCHASED_CREDITS' } },
      });
    const ledger = () =>
      f.db.walletTransaction.findMany({
        where: { wallet: { userId: buyer.id } },
        orderBy: { id: 'asc' },
        select: { amount: true },
      });
    expect((await wallet()).balance).toBe(100);
    expect(await ledger()).toEqual([{ amount: 100 }]);
    expect(await f.db.paymentWebhook.count({ where: { eventId: event.eventId } })).toBe(1);

    const partial = {
      ...event,
      eventId: randomUUIDv7(),
      transactionId: randomUUIDv7(),
      outcome: 'refund',
      originalTransactionId: order.id,
      amount: 2400,
    } as const;
    expect((await f.webhook({ ...partial, originalTransactionId: randomUUIDv7() })).status).toBe(
      409,
    );
    expect((await f.webhook(partial)).status).toBe(200);
    expect((await f.webhook({ ...partial, eventId: randomUUIDv7() })).status).toBe(200);
    expect((await wallet()).balance).toBe(52);
    expect((await f.db.order.findUnique({ where: { id: order.id } }))?.status).toBe(
      'PARTIALLY_REFUNDED',
    );
    const refund = await buyer.request(path, 'POST', { outcome: 'refund' });
    expect(paymentOrder.parse((await refund.json()).data)).toMatchObject({
      status: 'REFUNDED',
      refundedAmount: order.amount,
    });
    expect((await f.webhook(event)).status).toBe(200);
    expect((await wallet()).balance).toBe(0);
    expect(await ledger()).toEqual([{ amount: 100 }, { amount: -48 }, { amount: -52 }]);

    const lost = await checkout();
    await recordMockObservation(f.db, buyer.id, lost.id, 'paid');
    expect((await wallet()).balance).toBe(0);
    await Promise.all([reconcileMockPayments(f.db), reconcileMockPayments(f.db)]);
    expect(await reconcileMockPayments(f.db)).toBe(0);
    expect((await wallet()).balance).toBe(100);
    expect((await f.db.order.findUnique({ where: { id: lost.id } }))?.status).toBe('PAID');
  } finally {
    await f.close();
  }
}, 25_000);
