import { events } from '@lamma/event-contracts';
import type { database, Transaction } from '@lamma/database';
import { paymentCopy, paymentAmount } from '@lamma/localization';
import { paymentProduct } from '@lamma/validation';

export async function enqueuePaymentReceipt(
  tx: Transaction,
  order: { id: string; userId: string },
) {
  await tx.outboxEvent.create({
    data: {
      eventType: events.paymentReceiptRequested,
      schemaVersion: 1,
      aggregateId: order.userId,
      correlationId: order.id,
      payload: {},
    },
  });
}

export async function deliverMockReceipts(db: ReturnType<typeof database>) {
  if (process.env.NODE_ENV === 'production') throw Error('Mock email is forbidden in production');
  if (process.env.EMAIL_PROVIDER === 'disabled') return 0;
  const pending = await db.outboxEvent.findMany({
    where: { eventType: events.paymentReceiptRequested, publishedAt: null },
    orderBy: { id: 'asc' },
    take: 50,
  });
  let delivered = 0;
  for (const item of pending) {
    delivered += await db.$transaction(
      async (tx) => {
        const claim = await tx.outboxEvent.updateMany({
          where: { id: item.id, publishedAt: null },
          data: { publishedAt: new Date() },
        });
        if (!claim.count) return 0;
        const order = await tx.order.findUniqueOrThrow({
          where: { id: item.correlationId, userId: item.aggregateId, paidAt: { not: null } },
        });
        const email = await tx.authIdentity.findUnique({
          where: { userId_kind: { userId: order.userId, kind: 'email' } },
          select: { verifiedAt: true },
        });
        if (!email?.verifiedAt) return 0;
        const content = (['ar-EG', 'en'] as const)
          .map((locale) => {
            const receipt = paymentCopy[locale].email;
            return [
              receipt.subject,
              paymentCopy[locale].products[paymentProduct.parse(order.product)],
              paymentAmount(order.amount, locale),
              receipt.reference + ' ' + order.id,
            ].join('\n');
          })
          .join('\n\n');
        // Capture the mock email without copying a verified address into billing storage.
        await tx.mockPaymentReceipt.upsert({
          where: { orderId: order.id },
          create: {
            orderId: order.id,
            subject: paymentCopy['ar-EG'].email.subject + ' · ' + paymentCopy.en.email.subject,
            body: content,
          },
          update: {},
        });
        return 1;
      },
      { timeout: 5000, maxWait: 2000 },
    );
  }
  return delivered;
}
