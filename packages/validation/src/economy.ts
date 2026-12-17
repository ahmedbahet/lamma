import { z } from 'zod';
import { pageParameters, paginated } from './pagination';
import { operation } from './profiles';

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
export const rewardsView = objectiveList.extend({
  experience: z.strictObject({
    xp: z.int().nonnegative(),
    level: z.int().positive(),
    curveVersion: z.int().positive(),
    nextLevelXp: z.int().positive().nullable(),
  }),
});
export const economyPaths = {
  '/api/v1/economy/wallet/balances': { get: operation('walletBalances', walletBalances) },
  '/api/v1/economy/wallet/history': {
    get: { ...operation('walletHistory', walletHistory), parameters: pageParameters },
  },
  '/api/v1/economy/rewards': { get: operation('readRewards', rewardsView) },
  '/api/v1/economy/missions': { get: operation('listMissions', objectiveList) },
  '/api/v1/economy/claims': { post: operation('claimObjective', objective, objectiveClaim) },
};
