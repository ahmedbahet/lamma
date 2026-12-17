import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { grantReward } from '../../apps/api/src/economy/rewards.repository';
import {
  objectiveList,
  rewardsView,
  walletBalances,
  walletHistory,
} from '../../packages/validation/src';
import { fixture } from './profile-fixture';

it('tracks verified progress, claims only once and keeps wallet reads private', async () => {
  const f = await fixture();
  try {
    const owner = await f.account();
    const outsider = await f.account();
    const missions = async () =>
      objectiveList.parse((await (await owner.request('economy/missions')).json()).data);
    const [daily] = (await missions()).items;
    if (!daily) throw Error('MISSING_MISSION');
    const input = { objectiveId: daily.id, period: daily.period };
    const claim = () => owner.request('economy/claims', 'POST', input);
    expect(await fetch(f.base + 'economy/wallet/balances').then(({ status }) => status)).toBe(403);
    expect((await claim()).status).toBe(409);
    expect((await owner.request('economy/claims', 'POST', { ...input, coins: 200 })).status).toBe(
      400,
    );
    for (const ruleCode of ['CASUAL_FINISH', 'GAME_WIN']) {
      await f.db.$transaction((tx) =>
        grantReward(tx, owner.id, {
          ruleCode,
          sourceId: randomUUIDv7(),
          sourceEventId: randomUUIDv7(),
          occurredAt: new Date(),
        }),
      );
    }
    expect((await missions()).items[0]?.progress).toBe(2);
    expect((await outsider.request('economy/claims', 'POST', input)).status).toBe(409);
    const attempts = await Promise.all([claim(), claim(), claim()]);
    expect(attempts.map(({ status }) => status)).toEqual([200, 200, 200]);
    expect((await missions()).items[0]?.claimed).toBe(true);
    const rewards = rewardsView.parse((await (await owner.request('economy/rewards')).json()).data);
    const firstWin = rewards.items.find(({ code }) => code === 'first_win');
    expect(firstWin?.progress).toBe(1);
    expect(rewards.experience.xp).toBe(110);
    expect(
      (
        await owner.request('economy/claims', 'POST', {
          objectiveId: firstWin?.id,
          period: 'lifetime',
        })
      ).status,
    ).toBe(200);
    const balance = async (user: typeof owner) =>
      walletBalances.parse((await (await user.request('economy/wallet/balances')).json()).data);
    expect(await balance(owner)).toEqual({ earnedCoins: 65, purchasedCredits: 0 });
    expect(await balance(outsider)).toEqual({ earnedCoins: 0, purchasedCredits: 0 });
    const ledger = walletHistory.parse(
      (await (await owner.request('economy/wallet/history?limit=2')).json()).data,
    );
    expect(ledger.items).toHaveLength(2);
    const rest = walletHistory.parse(
      (await (await owner.request('economy/wallet/history?cursor=' + ledger.nextCursor)).json())
        .data,
    );
    expect(rest.items).toHaveLength(2);
    expect(rest.nextCursor).toBeNull();
    expect([...ledger.items, ...rest.items].reduce((sum, { amount }) => sum + amount, 0)).toBe(65);
  } finally {
    await f.close();
  }
}, 25000);
