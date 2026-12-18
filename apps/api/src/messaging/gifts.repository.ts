import type { Transaction } from '@lamma/database';
import type { CoinPurchase } from '@lamma/validation';
import { acquireCosmetic, recordGift } from '../economy/store.repository';
import { commitMessage } from './messaging.repository';
import { context } from './messaging.policy';

export async function sendCosmeticGift(
  tx: Transaction,
  senderId: string,
  conversationId: string,
  input: CoinPurchase,
) {
  const access = await context(tx, senderId, conversationId, true);
  const { conversation } = access;
  const recipientId = conversation.lowId === senderId ? conversation.highId : conversation.lowId;
  if (
    conversation.kind !== 'DIRECT' ||
    !recipientId ||
    recipientId === senderId ||
    (conversation.request && conversation.request.status !== 'ACCEPTED')
  )
    throw Error('DENIED');
  await context(tx, recipientId, conversationId);

  const identity = { conversationId, senderId, clientId: input.requestId };
  const prior = await tx.message.findUnique({
    where: { conversationId_senderId_clientId: identity },
    select: {
      id: true,
      clientId: true,
      sequence: true,
      gift: {
        select: {
          productId: true,
          inventory: { select: { price: { select: { version: true } } } },
        },
      },
    },
  });
  if (prior) {
    const { gift, ...ack } = prior;
    if (gift?.productId !== input.productId || gift.inventory?.price.version !== input.priceVersion)
      throw Error('IDEMPOTENCY_CONFLICT');
    return ack;
  }
  const item = await acquireCosmetic(tx, senderId, input, recipientId);
  const ack = await commitMessage(tx, senderId, { clientId: input.requestId }, access, false, {
    kind: 'virtualGift',
  });
  await recordGift(tx, ack.id, item);
  return ack;
}
