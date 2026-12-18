import type { Transaction } from '@lamma/database';
import { events } from '@lamma/event-contracts';
import type { CoinPurchase, EquipCosmetic } from '@lamma/validation';
import { economyAccess } from './economy.policy';
import { lockEconomy } from './rewards.repository';
import { postWalletMovement } from './wallet.repository';

function available(at: Date) {
  return { availableAt: { lte: at }, OR: [{ expiresAt: null }, { expiresAt: { gt: at } }] };
}

function priceSelection(at: Date) {
  return {
    where: { ...available(at), currency: 'EARNED_COINS' as const },
    orderBy: { version: 'desc' as const },
    take: 1,
  };
}

export async function readCatalog(tx: Transaction, at = new Date()) {
  const rows = await tx.catalogProduct.findMany({
    where: available(at),
    include: { prices: priceSelection(at) },
    orderBy: { id: 'asc' },
  });
  return {
    items: rows.flatMap(({ prices: [price], availableAt, expiresAt, ...item }) =>
      price
        ? [
            {
              ...item,
              availableAt: availableAt.toISOString(),
              expiresAt: expiresAt?.toISOString() ?? null,
              amount: price.amount,
              currency: price.currency,
              priceVersion: price.version,
              ownership: 'PERMANENT_SINGLE',
              refundPolicy: 'COMPENSATION_ONLY',
            },
          ]
        : [],
    ),
  };
}

export async function readInventory(tx: Transaction, ownerId: string) {
  const rows = await tx.inventoryItem.findMany({
    where: { ownerId, entitlement: { isNot: null } },
    include: { product: true, entitlement: true },
    orderBy: { id: 'desc' },
  });
  return {
    items: rows.map(({ id, productId, product, kind, acquiredAt, entitlement }) => ({
      id,
      productId,
      code: product.code,
      kind,
      equipped: !!entitlement?.equippedAt,
      acquiredAt: acquiredAt.toISOString(),
    })),
  };
}

export async function equippedCosmetics(tx: Transaction, ownerId: string) {
  const rows = await tx.entitlement.findMany({
    where: { ownerId, equippedAt: { not: null } },
    select: { item: { select: { product: { select: { code: true } } } } },
  });
  return rows.map(({ item }) => item.product.code);
}

function inventoryEvent(tx: Transaction, ownerId: string, correlationId: string) {
  return tx.outboxEvent.create({
    data: {
      eventType: events.inventoryChanged,
      aggregateId: ownerId,
      correlationId,
      schemaVersion: 1,
      payload: {},
    },
  });
}

export async function acquireCosmetic(
  tx: Transaction,
  buyerId: string,
  input: CoinPurchase,
  ownerId = buyerId,
) {
  const recipients = [...new Set([buyerId, ownerId])].sort();
  for (const id of recipients) {
    await lockEconomy(tx, id);
    await economyAccess(tx, id, 'store');
  }
  const { productId, priceVersion, requestId } = input;
  const gift = buyerId !== ownerId;
  const existing = await tx.inventoryItem.findUnique({
    where: { buyerId_requestId: { buyerId, requestId } },
    include: { price: true, product: true },
  });
  if (existing) {
    if (
      existing.ownerId !== ownerId ||
      existing.productId !== productId ||
      existing.price.version !== priceVersion
    )
      throw Error('IDEMPOTENCY_CONFLICT');
    return existing;
  }

  const at = new Date();
  const product = await tx.catalogProduct.findFirst({
    where: { id: productId, ...available(at) },
    include: { prices: priceSelection(at) },
  });
  if (!product || (gift && !product.giftable)) throw Error('NOT_FOUND');
  const [price] = product.prices;
  if (!price || price.version !== priceVersion) throw Error('PRICE_CHANGED');
  if (await tx.inventoryItem.findUnique({ where: { ownerId_productId: { ownerId, productId } } }))
    throw Error(gift ? 'CONFLICT' : 'ALREADY_OWNED');

  const source = await inventoryEvent(tx, ownerId, requestId);
  await postWalletMovement(tx, buyerId, {
    currency: 'EARNED_COINS',
    amount: -price.amount,
    reason: gift ? 'GIFT' : 'PURCHASE',
    sourceEventId: source.id,
    idempotencyKey: requestId,
  });
  const item = await tx.inventoryItem.create({
    data: { buyerId, ownerId, productId, kind: product.kind, priceId: price.id, requestId },
    include: { product: true, price: true },
  });
  await tx.entitlement.create({ data: { inventoryId: item.id, ownerId, kind: item.kind } });
  return item;
}

export async function setCosmetic(tx: Transaction, ownerId: string, input: EquipCosmetic) {
  await lockEconomy(tx, ownerId);
  await economyAccess(tx, ownerId, 'store');
  const { kind, inventoryId } = input;
  if (inventoryId && !(await tx.entitlement.findFirst({ where: { inventoryId, ownerId, kind } })))
    throw Error('NOT_FOUND');
  const removed = await tx.entitlement.updateMany({
    where: {
      ownerId,
      kind,
      equippedAt: { not: null },
      inventoryId: inventoryId ? { not: inventoryId } : undefined,
    },
    data: { equippedAt: null },
  });
  const applied = inventoryId
    ? await tx.entitlement.updateMany({
        where: { inventoryId, ownerId, kind, equippedAt: null },
        data: { equippedAt: new Date() },
      })
    : null;
  if (removed.count || applied?.count) await inventoryEvent(tx, ownerId, inventoryId ?? ownerId);
  return readInventory(tx, ownerId);
}

export function recordGift(
  tx: Transaction,
  messageId: string,
  item: { id: string; productId: string },
) {
  return tx.gift.create({ data: { messageId, inventoryId: item.id, productId: item.productId } });
}
