import {
  catalogView,
  coinPurchase,
  equipCosmetic,
  inventoryView,
  objective,
  objectiveClaim,
  objectiveList,
  purchaseReceipt,
  rewardsView,
  walletBalances,
  walletHistory,
  type CoinPurchase,
  type EquipCosmetic,
  type ObjectiveClaim,
} from '@lamma/validation';
import { call } from './profiles';

export const economy = {
  balances: () => call('economy/wallet/balances', walletBalances),
  history: (cursor?: string) =>
    call(
      'economy/wallet/history' + (cursor ? '?' + new URLSearchParams({ cursor }) : ''),
      walletHistory,
    ),
  catalog: () => call('economy/catalog', catalogView),
  purchase: (input: CoinPurchase) =>
    call('economy/purchases', purchaseReceipt, coinPurchase.parse(input)),
  inventory: () => call('economy/inventory', inventoryView),
  equip: (input: EquipCosmetic) =>
    call('economy/inventory/equip', inventoryView, equipCosmetic.parse(input)),
  missions: () => call('economy/missions', objectiveList),
  rewards: () => call('economy/rewards', rewardsView),
  claim: (input: ObjectiveClaim) => call('economy/claims', objective, objectiveClaim.parse(input)),
};
