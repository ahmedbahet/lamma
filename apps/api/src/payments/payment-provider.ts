import { createHmac, timingSafeEqual } from 'node:crypto';
import { paymentObservation, type PaymentObservation } from '@lamma/validation';
export type CheckoutRequest = {
  orderId: string;
  amount: number;
  currency: 'EGP';
  returnUrl: string;
};

export interface PaymentProvider {
  readonly name: 'mock' | 'paymob';
  createCheckout(request: CheckoutRequest): Promise<{ providerOrderId: string; url: string }>;
  verifyWebhook(body: Buffer, signature: unknown): PaymentObservation | null;
}

export function matchesSignature(expected: Buffer, signature: unknown) {
  if (typeof signature !== 'string' || !/^[0-9a-f]+$/i.test(signature)) return false;
  if (signature.length !== expected.length * 2) return false;
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}

export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock';

  constructor(
    private readonly key: Buffer,
    private readonly webUrl: string,
    runtime = process.env.NODE_ENV,
  ) {
    if (runtime === 'production' || process.env.NODE_ENV === 'production') {
      throw Error('Mock payments are forbidden in production');
    }
  }

  async createCheckout({ orderId }: CheckoutRequest) {
    const url = new URL('/checkout', this.webUrl);
    url.searchParams.set('mockOrder', orderId);
    return { providerOrderId: orderId, url: url.href };
  }

  sign(event: PaymentObservation) {
    const body = Buffer.from(JSON.stringify(paymentObservation.parse(event)));
    return { body, signature: this.digest(body).toString('hex') };
  }

  verifyWebhook(body: Buffer, signature: unknown) {
    if (!matchesSignature(this.digest(body), signature)) return null;
    try {
      return paymentObservation.parse(JSON.parse(body.toString('utf8')));
    } catch {
      return null;
    }
  }

  private digest(body: Buffer) {
    return createHmac('sha256', this.key).update(body).digest();
  }
}
