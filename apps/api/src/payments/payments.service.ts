import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { environment, featureEnabled } from '@lamma/config';
import type { database } from '@lamma/database';
import { MockPaymentProvider } from './payment-provider';
import { markMockReconciled, settlePayment } from './settlement.repository';

@Injectable()
export class PaymentsService {
  private readonly env = environment('api');
  readonly mock = featureEnabled('payments', this.env)
    ? new MockPaymentProvider(randomBytes(32), this.env.WEB_URL, this.env.NODE_ENV)
    : null;

  mockProvider() {
    if (!this.mock) throw Error('NOT_FOUND');
    return this.mock;
  }

  get webUrl() {
    return this.env.WEB_URL;
  }

  async webhook(db: ReturnType<typeof database>, body: Buffer | undefined, signature: unknown) {
    const mock = this.mockProvider();
    const event = body && mock.verifyWebhook(body, signature);
    if (!event) throw Error('DENIED');
    await settlePayment(db, mock.name, event);
    await markMockReconciled(db, event.eventId);
  }
}
