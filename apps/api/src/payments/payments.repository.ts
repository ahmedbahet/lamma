import { randomUUIDv7 } from 'node:crypto';
import type { Transaction } from '@lamma/database';
import { ownsResource } from '@lamma/permissions';
import type { PageQuery, PaymentProduct, StartCheckout } from '@lamma/validation';
import type { MockPaymentProvider } from './payment-provider';

export const mockPrices = {
  credits_100: { amount: 4900, creditQuantity: 100 },
  plus_monthly: { amount: 9900, creditQuantity: 0 },
  plus_annual: { amount: 99000, creditQuantity: 0 },
} satisfies Record<PaymentProduct, { amount: number; creditQuantity: number }>;

const orderDetails = {
  refunds: { select: { amount: true } },
  mockReceipt: { select: { issuedAt: true } },
} as const;

type OrderView = {
  id: string;
  product: string;
  status: string;
  amount: number;
  currency: string;
  creditQuantity: number;
  paidAt: Date | null;
  createdAt: Date;
  refunds: { amount: number }[];
  mockReceipt: { issuedAt: Date } | null;
};

function orderView(row: OrderView) {
  const { id, product, status, amount, currency, creditQuantity, paidAt, createdAt, refunds } = row;
  return {
    id,
    product,
    status,
    amount,
    currency,
    creditQuantity,
    paidAt: paidAt?.toISOString() ?? null,
    createdAt: createdAt.toISOString(),
    refundedAmount: refunds.reduce((total, refund) => total + refund.amount, 0),
    receiptIssuedAt: row.mockReceipt?.issuedAt.toISOString() ?? null,
  };
}

export async function findOwnedOrder(tx: Transaction, userId: string, id: string) {
  const row = await tx.order.findUnique({
    where: { id, userId, ...(process.env.NODE_ENV !== 'production' && { user: { state: { in: ['ACTIVE', 'RESTRICTED'] } } }) },
    include: orderDetails,
  });
  if (!row || !ownsResource(userId, row.userId)) throw Error('NOT_FOUND');
  return row;
}

export async function readOrder(tx: Transaction, userId: string, id: string) {
  return orderView(await findOwnedOrder(tx, userId, id));
}

export async function listOrders(tx: Transaction, userId: string, { cursor, limit }: PageQuery) {
  const rows = await tx.order.findMany({
    where: { userId, id: cursor ? { lt: cursor } : undefined },
    take: limit + 1,
    orderBy: { id: 'desc' },
    include: orderDetails,
  });
  return {
    items: rows.slice(0, limit).map(orderView),
    nextCursor: rows.length > limit ? (rows[limit - 1]?.id ?? null) : null,
  };
}

export async function startMockOrder(
  tx: Transaction,
  userId: string,
  input: StartCheckout,
  provider: MockPaymentProvider,
  webUrl: string,
) {
  const { product, requestId } = input;
  const { amount, creditQuantity } = mockPrices[product];
  const id = randomUUIDv7();
  // Insert on conflict serializes concurrent uses of the same client request ID.
  const created = await tx.$executeRaw`
    INSERT INTO orders (id, user_id, request_id, product, amount, currency, credit_quantity)
    VALUES (${id}::uuid, ${userId}::uuid, ${requestId}::uuid, ${product}, ${amount}, 'EGP', ${creditQuantity})
    ON CONFLICT (user_id, request_id) DO NOTHING
  `;
  const order = await tx.order.findUniqueOrThrow({
    where: { userId_requestId: { userId, requestId } },
    include: orderDetails,
  });
  if (order.product !== product) throw Error('IDEMPOTENCY_CONFLICT');
  const returnUrl = new URL('/orders', webUrl);
  returnUrl.searchParams.set('order', order.id);
  const checkout = await provider.createCheckout({
    orderId: order.id,
    amount: order.amount,
    currency: 'EGP',
    returnUrl: returnUrl.href,
  });
  if (created) {
    await tx.paymentAttempt.create({
      data: {
        orderId: order.id,
        provider: provider.name,
        providerOrderId: checkout.providerOrderId,
      },
    });
  }
  return { order: orderView(order), checkoutUrl: order.status === 'PENDING' ? checkout.url : null };
}
