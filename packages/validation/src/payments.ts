import { z } from 'zod';
import { pageParameters, paginated } from './pagination';
import { operation } from './profiles';

export const paymentObservation = z
  .strictObject({
    eventId: z.string().min(1).max(160),
    providerOrderId: z.string().min(1).max(100),
    transactionId: z.string().min(1).max(100),
    originalTransactionId: z.string().min(1).max(100).optional(),
    amount: z.number().int().positive().max(2_000_000_000),
    currency: z.literal('EGP'),
    outcome: z.enum(['pending', 'paid', 'failed', 'canceled', 'refund', 'disputed']),
  })
  .refine((event) => {
    const adjustment = event.outcome === 'refund' || event.outcome === 'disputed';
    return adjustment ? !!event.originalTransactionId : event.originalTransactionId === undefined;
  });
export type PaymentObservation = z.infer<typeof paymentObservation>;

const providerId = z.number().int().positive();
export const paymobIntention = z.object({
  intention_order_id: providerId,
  client_secret: z.string().min(1),
});
export const paymobCallback = z.object({
  type: z.literal('TRANSACTION'),
  obj: z.object({
    amount_cents: z.number().int().positive(),
    created_at: z.string().min(1),
    currency: z.literal('EGP'),
    error_occured: z.boolean(),
    has_parent_transaction: z.boolean(),
    id: providerId,
    integration_id: providerId,
    is_3d_secure: z.boolean(),
    is_auth: z.boolean(),
    is_capture: z.boolean(),
    is_refunded: z.boolean(),
    is_standalone_payment: z.boolean(),
    is_voided: z.boolean(),
    order: z.object({ id: providerId }),
    owner: providerId,
    pending: z.boolean(),
    source_data: z.object({ pan: z.string(), sub_type: z.string(), type: z.string() }),
    success: z.boolean(),
  }),
});

export const paymentProduct = z.enum(['credits_100', 'plus_monthly', 'plus_annual']);
export type PaymentProduct = z.infer<typeof paymentProduct>;
const egp = z.literal('EGP');
const orderStatus = z.enum([
  'PENDING',
  'PAID',
  'FAILED',
  'CANCELED',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
  'DISPUTED',
]);
const pricedProduct = z.strictObject({
  product: paymentProduct,
  amount: z.int().positive(),
  currency: egp,
  creditQuantity: z.int().nonnegative(),
});
export const paymentCatalog = z.strictObject({ items: z.array(pricedProduct) });
export const paymentOrderId = z.uuidv7();
const checkoutUrl = z.url({ protocol: /^https?$/ });
export const paymentOrder = pricedProduct.extend({
  id: paymentOrderId,
  status: orderStatus,
  refundedAmount: z.int().nonnegative(),
  paidAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export const paymentOrders = paginated(paymentOrder);
export const startCheckout = z.strictObject({ product: paymentProduct, requestId: z.uuidv7() });
export type StartCheckout = z.infer<typeof startCheckout>;
export const checkoutSession = z.strictObject({
  order: paymentOrder,
  checkoutUrl: checkoutUrl.nullable(),
});
export const mockPaymentAction = z.strictObject({
  outcome: z.enum(['paid', 'failed', 'canceled', 'refund', 'disputed']),
});
export const paymentPaths = {
  '/api/v1/payments/catalog': { get: operation('paymentCatalog', paymentCatalog) },
  '/api/v1/payments/checkout': { post: operation('startCheckout', checkoutSession, startCheckout) },
  '/api/v1/payments/orders': {
    get: { ...operation('paymentOrders', paymentOrders), parameters: pageParameters },
  },
  '/api/v1/payments/orders/{id}': {
    get: {
      ...operation('paymentOrder', paymentOrder),
      parameters: [
        { name: 'id', in: 'path', required: true, schema: z.toJSONSchema(paymentOrderId) },
      ],
    },
  },
  '/api/v1/payments/orders/{id}/mock': {
    post: {
      ...operation('simulateDevelopmentPayment', paymentOrder, mockPaymentAction),
      parameters: [
        { name: 'id', in: 'path', required: true, schema: z.toJSONSchema(paymentOrderId) },
      ],
    },
  },
};
