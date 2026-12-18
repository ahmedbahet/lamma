import { createHmac } from 'node:crypto';
import { paymentObservation, paymobCallback, paymobIntention } from '@lamma/validation';
import { matchesSignature } from './payment-provider';
import type { CheckoutRequest, PaymentProvider } from './payment-provider';

type IntentionRequest = {
  amount: number;
  currency: 'EGP';
  special_reference: string;
  notification_url: string;
  redirection_url: string;
  payment_methods: number[];
  billing_data: Record<string, string>;
};

// Kept outside the runtime provider factory. The caller supplies a transport.
export class PaymobAdapter implements PaymentProvider {
  readonly name = 'paymob';

  constructor(
    private readonly config: {
      publicKey: string;
      hmacKey: string;
      integrationId: number;
      notificationUrl: string;
      billingData: (orderId: string) => Promise<Record<string, string>>;
    },
    private readonly createIntention: (request: IntentionRequest) => Promise<unknown>,
  ) {}

  async createCheckout(request: CheckoutRequest) {
    const response = paymobIntention.parse(
      await this.createIntention({
        amount: request.amount,
        currency: request.currency,
        special_reference: request.orderId,
        notification_url: this.config.notificationUrl,
        redirection_url: request.returnUrl,
        payment_methods: [this.config.integrationId],
        billing_data: await this.config.billingData(request.orderId),
      }),
    );
    const url = new URL('https://accept.paymob.com/unifiedcheckout/');
    url.searchParams.set('publicKey', this.config.publicKey);
    url.searchParams.set('clientSecret', response.client_secret);
    return { providerOrderId: String(response.intention_order_id), url: url.href };
  }

  verifyWebhook(body: Buffer, signature: unknown) {
    let t: ReturnType<typeof paymobCallback.parse>['obj'];
    try {
      t = paymobCallback.parse(JSON.parse(body.toString('utf8'))).obj;
    } catch {
      return null;
    }
    const signedFields = [
      t.amount_cents,
      t.created_at,
      t.currency,
      t.error_occured,
      t.has_parent_transaction,
      t.id,
      t.integration_id,
      t.is_3d_secure,
      t.is_auth,
      t.is_capture,
      t.is_refunded,
      t.is_standalone_payment,
      t.is_voided,
      t.order.id,
      t.owner,
      t.pending,
      t.source_data.pan,
      t.source_data.sub_type,
      t.source_data.type,
      t.success,
    ];
    const digest = createHmac('sha512', this.config.hmacKey).update(signedFields.join('')).digest();
    if (!matchesSignature(digest, signature) || t.integration_id !== this.config.integrationId) {
      return null;
    }
    // Only signed standalone checkout facts are mapped. Parent/refund semantics need merchant fixtures.
    if (!t.is_standalone_payment || t.has_parent_transaction || t.is_refunded || t.is_auth) {
      return null;
    }
    const outcome = t.pending
      ? 'pending'
      : t.is_voided
        ? 'canceled'
        : t.success && !t.error_occured
          ? 'paid'
          : 'failed';
    return (
      paymentObservation.safeParse({
        eventId: `${t.id}:${outcome}`,
        providerOrderId: String(t.order.id),
        transactionId: String(t.id),
        amount: t.amount_cents,
        currency: t.currency,
        outcome,
      }).data ?? null
    );
  }
}
