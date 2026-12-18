import { createHmac, randomBytes } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { MockPaymentProvider } from './payment-provider';
import { PaymobAdapter } from './paymob.adapter';

test('mock checkout stays within the app and accepts only authenticated observations', async () => {
  const key = randomBytes(32);
  const mock = new MockPaymentProvider(key, 'http://localhost:3000');
  const checkout = await mock.createCheckout({
    orderId: 'fixture-order',
    amount: 100,
    currency: 'EGP',
    returnUrl: 'http://localhost:3000/orders',
  });
  expect(checkout.url).toBe('http://localhost:3000/checkout?mockOrder=fixture-order');
  const event = {
    eventId: 'fixture-event',
    providerOrderId: checkout.providerOrderId,
    transactionId: 'fixture-txn',
    amount: 100,
    currency: 'EGP',
    outcome: 'paid',
  } as const;
  const { body, signature } = mock.sign(event);
  expect(mock.verifyWebhook(body, signature)).toEqual(event);
  expect(
    mock.verifyWebhook(Buffer.from(body.toString().replace('100', '500')), signature),
  ).toBeNull();
  expect(() => new MockPaymentProvider(key, 'http://localhost:3000', 'production')).toThrow();
});

test('Paymob maps hosted checkout and validates signed order and amount using fixtures', async () => {
  const hmacKey = randomBytes(32).toString('hex');
  const createIntention = vi.fn(async () => ({ intention_order_id: 44, client_secret: 'fixture' }));
  const adapter = new PaymobAdapter(
    {
      publicKey: 'fixture-public',
      hmacKey,
      integrationId: 42,
      notificationUrl: 'https://example.test/webhooks/paymob',
      billingData: async () => ({}),
    },
    createIntention,
  );
  const checkout = await adapter.createCheckout({
    orderId: 'fixture-order',
    amount: 150,
    currency: 'EGP',
    returnUrl: 'https://example.test/orders',
  });
  expect(createIntention).toHaveBeenCalledWith(
    expect.objectContaining({
      amount: 150,
      currency: 'EGP',
      special_reference: 'fixture-order',
      payment_methods: [42],
    }),
  );
  expect(checkout).toEqual({
    providerOrderId: '44',
    url: 'https://accept.paymob.com/unifiedcheckout/?publicKey=fixture-public&clientSecret=fixture',
  });
  const obj = {
    id: 21,
    amount_cents: 150,
    created_at: '2020-03-25T18:39:44.719228',
    currency: 'EGP',
    error_occured: false,
    has_parent_transaction: false,
    integration_id: 42,
    is_3d_secure: true,
    is_auth: false,
    is_capture: false,
    is_refunded: false,
    is_standalone_payment: true,
    is_voided: false,
    order: { id: 44 },
    owner: 76,
    pending: false,
    source_data: { pan: '2346', sub_type: 'MasterCard', type: 'card' },
    success: true,
  };
  const body = () => Buffer.from(JSON.stringify({ type: 'TRANSACTION', obj }));
  const signature = createHmac('sha512', hmacKey)
    .update(
      '1502020-03-25T18:39:44.719228EGPfalsefalse2142truefalsefalsefalsetruefalse4476false2346MasterCardcardtrue',
    )
    .digest('hex');
  expect(adapter.verifyWebhook(body(), signature)).toEqual({
    eventId: '21:paid',
    providerOrderId: '44',
    transactionId: '21',
    amount: 150,
    currency: 'EGP',
    outcome: 'paid',
  });
  obj.order.id++;
  expect(adapter.verifyWebhook(body(), signature)).toBeNull();
  obj.order.id--;
  obj.amount_cents++;
  expect(adapter.verifyWebhook(body(), signature)).toBeNull();
});
