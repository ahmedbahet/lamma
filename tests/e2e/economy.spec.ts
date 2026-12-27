import { test, expect, type BrowserContext } from '@playwright/test';
import { visit } from './stable-navigation';
import { createHash, randomBytes, randomUUIDv7 } from 'node:crypto';
import { existsSync } from 'node:fs';
import { grantReward } from '../../apps/api/src/economy/rewards.repository';
import { postWalletMovement } from '../../apps/api/src/economy/wallet.repository';
import { database } from '../../packages/database/src';
import { economyCopy, load } from '../../packages/localization/src';

if (existsSync('.env')) process.loadEnvFile('.env');

test('Arabic mobile economy shows live coins, claims a mission, equips a purchase and delivers a gift', async ({
  page,
  context,
  browser,
}) => {
  test.setTimeout(150000);
  const db = database();
  const other = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const people: string[] = [];
  let chatId: string | undefined;
  const c = economyCopy['ar-EG'];
  const base = 'http://127.0.0.1:3000';
  const number = (n: number) => n.toLocaleString('ar-EG');

  async function account(client: BrowserContext) {
    const token = randomBytes(32).toString('base64url');
    const hash = createHash('sha256').update(token).digest('hex');
    const username = 'p' + randomBytes(8).toString('hex');
    const { id } = await db.user.create({
      data: {
        state: 'ACTIVE',
        profile: {
          create: {
            username,
            normalizedUsername: username,
            displayName: 'لاعب تجريبي',
            privateName: 'خاص',
            birthDate: new Date('2000-01-01'),
          },
        },
        sessions: {
          create: { tokenHash: hash, deviceHash: hash, expiresAt: new Date(Date.now() + 600000) },
        },
      },
    });
    people.push(id);
    await client.addCookies([{ name: 'lamma', value: token, url: base, httpOnly: true }]);
    return id;
  }

  async function clickWrite(name: string, endpoint: string) {
    const response = page.waitForResponse(
      (result) =>
        new URL(result.url()).pathname === '/api/v1/' + endpoint &&
        result.request().method() === 'POST',
    );
    await page.getByRole('button', { name, exact: true }).click();
    expect((await response).status()).toBe(200);
  }

  try {
    const sender = await account(context);
    const receiver = await account(other);
    const [lowId, highId] = sender < receiver ? [sender, receiver] : [receiver, sender];
    const chat = await db.conversation.create({
      data: {
        kind: 'DIRECT',
        creatorId: sender,
        lowId,
        highId,
        members: { createMany: { data: [{ userId: sender }, { userId: receiver }] } },
      },
    });
    chatId = chat.id;
    for (const ruleCode of ['GAME_WIN', 'CASUAL_FINISH', 'ONBOARDING']) {
      await db.$transaction((tx) =>
        grantReward(tx, sender, {
          ruleCode,
          sourceId: randomUUIDv7(),
          sourceEventId: randomUUIDv7(),
          occurredAt: new Date(),
        }),
      );
    }
    await page.goto('/wallet');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const header = page.locator('header .wallet-pill');
    await expect(header).toHaveText(number(40));
    const movement = randomUUIDv7();
    await db.$transaction((tx) =>
      postWalletMovement(tx, sender, {
        currency: 'EARNED_COINS',
        amount: 1,
        reason: 'FIXTURE',
        idempotencyKey: movement,
        sourceEventId: movement,
      }),
    );
    await expect(header).toHaveText(number(41), { timeout: 25000 });
    await page.getByRole('link', { name: c.titles.missions }).click();
    await clickWrite(c.claim + ' ' + c.objectives.play_two, 'economy/claims');
    await expect(header).toHaveText(number(61));
    await page.getByRole('link', { name: c.titles.rewards }).click();
    await expect(page.getByRole('heading', { name: c.achievements })).toBeVisible();
    await page.getByRole('link', { name: c.titles.store }).click();
    await clickWrite(c.buy + ' ' + c.products.nile_frame.name, 'economy/purchases');
    await page.getByRole('link', { name: c.titles.inventory }).click();
    await clickWrite(c.equip, 'economy/inventory/equip');
    await visit(page, '/profile/me');
    await expect(page.locator('.cosmetic-frame-nile')).toBeVisible({ timeout: 25000 });

    await visit(page, '/chats/' + chat.id);
    await page.getByRole('button', { name: c.chooseGift }).click();
    await clickWrite(
      c.sendGift + ' ' + c.products.hibiscus_badge.name,
      'chats/' + chat.id + '/gifts',
    );
    await expect(page.getByText(c.giftSent, { exact: true })).toBeVisible();
    const receivingPage = await other.newPage();
    await receivingPage.goto(base + '/chats/' + chat.id);
    await expect(
      receivingPage.getByText(c.products.hibiscus_badge.name, { exact: true }),
    ).toBeVisible();
    await visit(receivingPage, base + '/inventory');
    await expect(
      receivingPage.getByRole('heading', { name: c.products.hibiscus_badge.name }),
    ).toBeVisible();
    await context.setOffline(true);
    await expect(page.getByText(load('ar-EG').t('offline'), { exact: true })).toBeVisible();
    await context.setOffline(false);
  } finally {
    await other.close();
    if (chatId) await db.conversation.delete({ where: { id: chatId } });
    const userId = { in: people };
    await db.userEvent.deleteMany({ where: { userId } });
    await db.outboxEvent.deleteMany({ where: { aggregateId: userId } });
    await db.session.deleteMany({ where: { userId } });
    await db.userProfile.deleteMany({ where: { userId } });
    await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
  }
});
