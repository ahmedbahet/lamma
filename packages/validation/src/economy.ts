import { z } from 'zod';
import { pageParameters, paginated } from './pagination';
import { operation } from './profiles';
import { cosmeticCode, cosmeticKind } from './cosmetics';

export const walletCurrency = z.enum(['EARNED_COINS', 'PURCHASED_CREDITS']);
export const walletBalances = z.strictObject({
  earnedCoins: z.int().nonnegative(),
  purchasedCredits: z.int().nonnegative(),
});
export const walletHistory = paginated(
  z.strictObject({
    id: z.uuidv7(),
    currency: walletCurrency,
    amount: z.int(),
    reason: z.enum(['REWARD', 'PURCHASE', 'GIFT', 'FIXTURE', 'CORRECTION']),
    createdAt: z.iso.datetime(),
  }),
);
export const objectivePeriod = z.union([z.literal('lifetime'), z.iso.date()]);
export const objectiveClaim = z.strictObject({ objectiveId: z.uuidv7(), period: objectivePeriod });
export type ObjectiveClaim = z.infer<typeof objectiveClaim>;
export const objective = z.strictObject({
  id: z.uuidv7(),
  code: z.enum(['play_two', 'first_win', 'play_five']),
  period: objectivePeriod,
  goal: z.int().positive(),
  progress: z.int().nonnegative(),
  claimed: z.boolean(),
  xp: z.int().nonnegative(),
  coins: z.int().nonnegative(),
});
export const objectiveList = z.strictObject({ items: z.array(objective) });
export type ObjectiveView = z.infer<typeof objective>;
export const rewardsView = objectiveList.extend({
  experience: z.strictObject({
    xp: z.int().nonnegative(),
    level: z.int().positive(),
    curveVersion: z.int().positive(),
    nextLevelXp: z.int().positive().nullable(),
  }),
});
export const coinPurchase = z.strictObject({
  productId: z.uuidv7(),
  priceVersion: z.int().positive(),
  requestId: z.uuidv7(),
});
export type CoinPurchase = z.infer<typeof coinPurchase>;
export const catalogView = z.strictObject({
  items: z.array(
    z.strictObject({
      id: z.uuidv7(),
      code: cosmeticCode,
      kind: cosmeticKind,
      giftable: z.boolean(),
      availableAt: z.iso.datetime(),
      expiresAt: z.iso.datetime().nullable(),
      ownership: z.literal('PERMANENT_SINGLE'),
      refundPolicy: z.literal('COMPENSATION_ONLY'),
      priceVersion: z.int().positive(),
      amount: z.int().positive(),
      currency: z.literal('EARNED_COINS'),
    }),
  ),
});
export const purchaseReceipt = z.strictObject({ inventoryId: z.uuidv7(), productId: z.uuidv7() });
export const inventoryView = z.strictObject({
  items: z.array(
    z.strictObject({
      id: z.uuidv7(),
      productId: z.uuidv7(),
      code: cosmeticCode,
      kind: cosmeticKind,
      acquiredAt: z.iso.datetime(),
      equipped: z.boolean(),
    }),
  ),
});
export const equipCosmetic = z.strictObject({
  kind: cosmeticKind,
  inventoryId: z.uuidv7().nullable(),
});
export type EquipCosmetic = z.infer<typeof equipCosmetic>;
export const economyPaths = {
  '/api/v1/economy/wallet/balances': { get: operation('walletBalances', walletBalances) },
  '/api/v1/economy/wallet/history': {
    get: { ...operation('walletHistory', walletHistory), parameters: pageParameters },
  },
  '/api/v1/economy/rewards': { get: operation('readRewards', rewardsView) },
  '/api/v1/economy/missions': { get: operation('listMissions', objectiveList) },
  '/api/v1/economy/claims': { post: operation('claimObjective', objective, objectiveClaim) },
  '/api/v1/economy/catalog': { get: operation('listCosmetics', catalogView) },
  '/api/v1/economy/purchases': {
    post: operation('purchaseCosmetic', purchaseReceipt, coinPurchase),
  },
  '/api/v1/economy/inventory': { get: operation('readInventory', inventoryView) },
  '/api/v1/economy/inventory/equip': {
    post: operation('equipCosmetic', inventoryView, equipCosmetic),
  },
};
