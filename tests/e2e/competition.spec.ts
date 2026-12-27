import { test, expect } from '@playwright/test';
import { visit } from './stable-navigation';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { database } from '../../packages/database/src';
import { gameCopy } from '../../packages/localization/src/games';

if (existsSync('.env')) process.loadEnvFile('.env');

test('Arabic mobile competition screens create a team and join a ranked battle', async ({ page, context, browser }) => {
  test.setTimeout(210000);
  const db = database();
  const people: string[] = [];
  const peer = await browser.newContext({ viewport: { width: 390, height: 844 } });
  let roomId: string | undefined;
  async function account(client: typeof peer) {
    const token = randomBytes(32).toString('base64url');
    const hash = createHash('sha256').update(token).digest('hex');
    const username = 'p' + randomBytes(8).toString('hex');
    const user = await db.user.create({ data: {
      state: 'ACTIVE',
      profile: { create: { username, normalizedUsername: username, displayName: 'لاعب تجريبي',
        privateName: 'خاص', birthDate: new Date('2000-01-01') } },
      sessions: { create: { tokenHash: hash, deviceHash: hash, expiresAt: new Date(Date.now() + 600000) } },
    } });
    people.push(user.id);
    await client.addCookies([{ name: 'lamma', value: token, url: 'http://127.0.0.1:3000', httpOnly: true }]);
  }
  try {
    await Promise.all([account(context), account(peer)]);
    await page.goto('/teams');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { name: 'الفرق', exact: true })).toBeVisible();
    await page.getByLabel('اسم الفريق').fill('فريق القاهرة');
    const saved = page.waitForResponse((response) => response.url().endsWith('/competition/teams') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'إنشاء فريق' }).click();
    expect((await saved).status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'فريق القاهرة' })).toBeVisible();
    await page.getByRole('link', { name: 'البطولات', exact: true }).click();
    await expect(page).toHaveURL(/\/tournaments$/, { timeout: 45000 });
    await expect(page.getByRole('heading', { name: 'البطولات', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'إنشاء بطولة', exact: true }).click();
    await expect(page.getByLabel('اسم البطولة')).toBeVisible();

    const other = await peer.newPage();
    const c = gameCopy['ar-EG'];
    await Promise.all([visit(page, '/battles/ranked'), other.goto('http://127.0.0.1:3000/battles/ranked')]);
    await expect(page.getByRole('heading', { name: 'اللعب المصنّف' })).toBeVisible();
    await expect(other.getByRole('button', { name: c.quickPlaySearch })).toBeVisible();
    const ticketPost = (response: { url: () => string; request: () => { method: () => string } }) =>
      response.url().endsWith('/matchmaking/tickets') && response.request().method() === 'POST';
    const waiting = page.waitForResponse(ticketPost);
    await page.getByRole('button', { name: c.quickPlaySearch }).click();
    expect((await waiting).status()).toBe(200);
    await expect(page.getByText(c.quickPlayWaiting)).toBeVisible();
    const matched = other.waitForResponse(ticketPost);
    await other.getByRole('button', { name: c.quickPlaySearch }).click();
    const response = await matched;
    expect(response.status()).toBe(200);
    roomId = (await response.json()).data.roomId;
    expect(roomId).toBeTruthy();
    const entry = page.getByRole('link', { name: c.quickPlayMatched });
    await expect(entry).toHaveAttribute('href', '/game-room/' + roomId);
    const admission = page.waitForResponse((response) =>
      new URL(response.url()).pathname === '/api/v1/rooms/' + roomId && response.request().method() === 'GET',
      { timeout: 45000 },
    );
    await entry.click();
    expect((await admission).status()).toBe(200);
    await expect(page).toHaveURL('http://127.0.0.1:3000/game-room/' + roomId, { timeout: 45000 });
    await expect(page.getByRole('heading', { name: 'المواجهات', exact: true })).toBeVisible({ timeout: 30000 });
    await visit(page, '/seasons', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('الموسم الحالي')).toBeVisible();
    // Follow the competition link instead of interrupting the client router.
    await page.locator('a[href="/leaderboards"]').filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/leaderboards$/, { timeout: 45000 });
    await expect(page.getByRole('heading', { name: 'لوحات المتصدرين' })).toBeVisible();
  } finally {
    await peer.close();
    if (roomId) {
      const { configId } = await db.gameRoom.findUniqueOrThrow({ where: { id: roomId } });
      await db.battleMatch.delete({ where: { roomId } });
      await db.gameRoom.delete({ where: { id: roomId } });
      await db.gameConfig.delete({ where: { id: configId } });
    }
    const userId = { in: people };
    await db.team.deleteMany({ where: { ownerId: userId } });
    await db.matchmakingTicket.deleteMany({ where: { userId } });
    await db.securityEvent.deleteMany({ where: { userId } });
    await db.session.deleteMany({ where: { userId } });
    await db.userProfile.deleteMany({ where: { userId } });
    await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
  }
});
