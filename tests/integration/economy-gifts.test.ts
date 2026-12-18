import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { postWalletMovement } from '../../apps/api/src/economy/wallet.repository';
import {
  catalogView,
  chatKey,
  inventoryView,
  messageAck,
  messagePage,
  walletBalances,
} from '../../packages/validation/src';
import { fixture } from './profile-fixture';

it('delivers a cosmetic gift once, only in an accepted and unblocked direct chat', async () => {
  const f = await fixture();
  const people: string[] = [];
  try {
    const sender = await f.account();
    const recipient = await f.account();
    const outsider = await f.account();
    people.push(sender.id, recipient.id, outsider.id);
    const opening = randomUUIDv7();
    await f.db.$transaction((tx) =>
      postWalletMovement(tx, sender.id, {
        amount: 40,
        currency: 'EARNED_COINS',
        reason: 'FIXTURE',
        sourceEventId: opening,
        idempotencyKey: opening,
      }),
    );
    const catalog = catalogView.parse(
      (await (await sender.request('economy/catalog')).json()).data,
    );
    const input = (kind: 'FRAME' | 'THEME' | 'BADGE' | 'STICKERS') => {
      const item = catalog.items.find((p) => p.kind === kind);
      if (!item) throw Error('MISSING_PRODUCT');
      return { productId: item.id, priceVersion: item.priceVersion, requestId: randomUUIDv7() };
    };
    const room = await sender.request('chats/direct', 'POST', {
      userId: recipient.id,
      initial: { clientId: randomUUIDv7(), text: 'Synthetic fixture' },
    });
    expect(room.status).toBe(200);
    const chat = chatKey.parse((await room.json()).data);
    const path = 'chats/' + chat.id;
    const item = input('FRAME');
    const send = () => sender.request(path + '/gifts', 'POST', item);
    expect((await send()).status).toBe(403);
    expect((await outsider.request(path + '/gifts', 'POST', item)).status).toBe(404);
    expect((await recipient.request(path + '/request', 'POST', { action: 'accept' })).status).toBe(
      200,
    );
    expect((await sender.request(path + '/gifts', 'POST', input('THEME'))).status).toBe(404);
    const responses = await Promise.all([send(), send(), send()]);
    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200]);
    const acks = await Promise.all(
      responses.map(async (response) => messageAck.parse((await response.json()).data)),
    );
    expect(new Set(acks.map(({ id }) => id)).size).toBe(1);
    const timeline = messagePage.parse(
      (await (await recipient.request(path + '/messages')).json()).data,
    );
    const gifts = timeline.items.filter(({ interactive }) => interactive === 'virtualGift');
    expect(gifts.map(({ gift }) => gift)).toEqual([{ code: 'nile_frame' }]);
    expect((await outsider.request(path + '/messages')).status).toBe(404);
    const inventory = inventoryView.parse(
      (await (await recipient.request('economy/inventory')).json()).data,
    );
    expect(inventory.items.map(({ code }) => code)).toEqual(['nile_frame']);
    expect((await sender.request(path + '/gifts', 'POST', input('BADGE'))).status).toBe(409);
    expect((await recipient.request('friendships/blocks/' + sender.id, 'POST', {})).status).toBe(
      200,
    );
    expect((await sender.request(path + '/gifts', 'POST', input('STICKERS'))).status).toBe(404);
    expect(await f.db.gift.count({ where: { message: { conversationId: chat.id } } })).toBe(1);
    const balance = async (user: typeof sender) =>
      walletBalances.parse((await (await user.request('economy/wallet/balances')).json()).data);
    expect(await balance(sender)).toEqual({ earnedCoins: 15, purchasedCredits: 0 });
    expect(await balance(recipient)).toEqual({ earnedCoins: 0, purchasedCredits: 0 });
  } finally {
    await f.db.conversation.deleteMany({ where: { creatorId: { in: people } } });
    await f.db.outboxEvent.deleteMany({ where: { aggregateId: { in: people } } });
    await f.close();
  }
}, 40000);
