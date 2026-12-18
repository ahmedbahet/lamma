import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { environment, featureEnabled } from '@lamma/config';
import { MockPaymentProvider } from './payment-provider';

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
}
