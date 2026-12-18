import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { postWalletMovement } from '../../apps/api/src/economy/wallet.repository';
import {
  catalogView,
  profileView,
  purchaseReceipt,
  walletBalances,
} from '../../packages/validation/src';
import { fixture } from './profile-fixture';

it('rejects overspending through concurrent purchases and equips only an owned cosmetic', async () => {
  const f = await fixture();
  try {
    const buyer = await f.account();
    const other = await f.account();
    for (const [currency, amount] of [
      ['EARNED_COINS', 25],
      ['PURCHASED_CREDITS', 90],
    ] as const) {
      const key = randomUUIDv7();
      await f.db.$transaction((tx) =>
        postWalletMovement(tx, buyer.id, {
          amount,
          currency,
          reason: 'FIXTURE',
          sourceEventId: key,
          idempotencyKey: key,
        }),
      );
    }
    const catalog = catalogView.parse((await (await buyer.request('economy/catalog')).json()).data);
    const products = catalog.items.filter(({ kind }) => kind === 'FRAME' || kind === 'BADGE');
    expect(products).toHaveLength(2);
    const inputs = products.map(({ id, priceVersion }) => ({
      productId: id,
      priceVersion,
      requestId: randomUUIDv7(),
    }));
    const purchase = (input: (typeof inputs)[number]) =>
      buyer.request('economy/purchases', 'POST', input);
    const [first] = inputs;
    if (!first) throw Error('MISSING_PRODUCT');
    expect((await purchase({ ...first, priceVersion: first.priceVersion + 1 })).status).toBe(409);
    const attempts = await Promise.all(inputs.map(purchase));
    expect(attempts.map(({ status }) => status).sort()).toEqual([200, 409]);
    const won = attempts.findIndex(({ ok }) => ok);
    const response = attempts[won],
      input = inputs[won],
      product = products[won];
    if (!response || !input || !product) throw Error('NO_PURCHASE');
    const receipt = purchaseReceipt.parse((await response.json()).data);
    const replay = await purchase(input);
    expect(purchaseReceipt.parse((await replay.json()).data)).toEqual(receipt);
    expect(await f.db.inventoryItem.count({ where: { ownerId: buyer.id } })).toBe(1);
    expect(await f.db.entitlement.count({ where: { ownerId: buyer.id } })).toBe(1);
    const wallet = walletBalances.parse(
      (await (await buyer.request('economy/wallet/balances')).json()).data,
    );
    expect(wallet).toEqual({ earnedCoins: 25 - product.amount, purchasedCredits: 90 });
    const equip = { kind: product.kind, inventoryId: receipt.inventoryId };
    expect((await other.request('economy/inventory/equip', 'POST', equip)).status).toBe(404);
    expect((await buyer.request('economy/inventory/equip', 'POST', equip)).status).toBe(200);
    const publicProfile = profileView.parse(
      (await (await other.request('profiles/' + buyer.username)).json()).data,
    );
    expect(publicProfile.cosmetics).toEqual([product.code]);
    expect(
      (await buyer.request('economy/inventory/equip', 'POST', { ...equip, inventoryId: null }))
        .status,
    ).toBe(200);
    const discrepancies = await f.db.$queryRaw<{ count: bigint }[]>`
      SELECT count(*) AS count FROM wallets w
      WHERE w.balance <> COALESCE(
        (SELECT sum(t.amount) FROM wallet_transactions t WHERE t.wallet_id = w.id), 0
      )
    `;
    expect(discrepancies).toEqual([{ count: 0n }]);
  } finally {
    await f.close();
  }
}, 25000);
