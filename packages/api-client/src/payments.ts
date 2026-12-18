import {
  billingView,
  changeRenewalInput,
  checkoutSession,
  mockPaymentAction,
  paymentCatalog,
  paymentOrder,
  paymentOrderId,
  paymentOrders,
  plusAppearanceInput,
  plusStats,
  startCheckout,
  type ChangeRenewal,
  type MockPaymentAction,
  type StartCheckout,
} from '@lamma/validation';
import { call } from './profiles';

const orderPath = (id: string) => 'payments/orders/' + paymentOrderId.parse(id);

export const payments = {
  catalog: () => call('payments/catalog', paymentCatalog),
  checkout: (input: StartCheckout) =>
    call('payments/checkout', checkoutSession, startCheckout.parse(input)),
  orders: (cursor?: string) =>
    call('payments/orders' + (cursor ? '?' + new URLSearchParams({ cursor }) : ''), paymentOrders),
  order: (id: string) => call(orderPath(id), paymentOrder),
  simulate: (id: string, action: MockPaymentAction) =>
    call(orderPath(id) + '/mock', paymentOrder, mockPaymentAction.parse(action)),
  billing: () => call('payments/billing', billingView),
  renewal: (input: ChangeRenewal) =>
    call('payments/billing/renewal', billingView, changeRenewalInput.parse(input)),
  appearance: (enabled: boolean) =>
    call('payments/billing/appearance', billingView, plusAppearanceInput.parse({ enabled })),
  stats: () => call('payments/billing/stats', plusStats),
};
