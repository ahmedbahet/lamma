import { z } from 'zod';

export const paymentObservation = z.strictObject({
  eventId: z.string().min(1).max(160),
  providerOrderId: z.string().min(1).max(100),
  transactionId: z.string().min(1).max(100),
  amount: z.number().int().positive().max(2_000_000_000),
  currency: z.literal('EGP'),
  outcome: z.enum(['pending', 'paid', 'failed', 'canceled', 'refund', 'disputed']),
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
