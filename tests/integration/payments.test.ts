import { randomBytes, randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { createApi } from '../../apps/api/src/main';
import { digest } from '../../apps/api/src/auth/challenge.service';
import { database } from '../../packages/database/src';
import { checkoutSession, paymentOrder, paymentOrders } from '../../packages/validation/src';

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
    async close() {
      await app.close();
      try {
        const userId = { in: users };
        await db.paymentAttempt.deleteMany({ where: { order: { userId } } });
        await db.order.deleteMany({ where: { userId } });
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
