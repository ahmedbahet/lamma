import { test, expect, type Page } from '@playwright/test';
import { randomBytes, createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { database } from '../../packages/database/src';
if (existsSync('.env')) process.loadEnvFile('.env');
const origin = 'http://127.0.0.1:3000';
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
async function signIn(db: ReturnType<typeof database>, p: Page) {
  const token = randomBytes(32).toString('base64url'),
    hash = createHash('sha256').update(token).digest('hex');
  const user = await db.user.create({
    data: {
      state: 'ACTIVE',
      sessions: {
        create: { tokenHash: hash, deviceHash: hash, expiresAt: new Date(Date.now() + 600000) },
      },
    },
  });
  await p.context().addCookies([{ name: 'lamma', value: token, url: origin, httpOnly: true }]);
  return user.id;
}
for (const [slug, count] of [
  ['egyptian-trivia', 10],
  ['who-knows-me', 2],
] as const)
  test('Arabic mobile match ' + slug, async ({ browser, page }) => {
    test.setTimeout(240000);
    const db = database(),
      peer = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const ids = await Promise.all([page, peer].map((p) => signIn(db, p)));
    let roomId = '';
    let disconnect: (() => Promise<void>) | undefined;
    await page.routeWebSocket(/\/socket\.io\//, (ws) => {
      const server = ws.connectToServer();
      disconnect = async () => {
        await server.close();
        await ws.close();
      };
    });
    try {
      await page.goto('/games/' + slug, { timeout: 90000 });
      await page.locator('a[href^="/games/create"]').click();
      await button(page, 'اعمل أوضة').click();
      const input = page.getByLabel('كود الدعوة');
      await expect(input).toBeVisible({ timeout: 30000 });
      roomId = page.url().split('/').pop()!;
      const code = await input.inputValue();
      const csrf = (await (await peer.request.get(origin + '/api/v1/auth/bootstrap')).json()).data
        .csrf;
      const joined = await peer.request.post(origin + '/api/v1/rooms/' + roomId, {
        headers: { origin, 'x-csrf-token': csrf },
        data: { op: 'join', code },
      });
      expect(joined.ok()).toBeTruthy();
      await peer.goto(page.url());
      for (const p of [page, peer]) {
        const channel = await p.context().newCDPSession(p);
        await channel.send('Network.enable');
        await channel.send('Network.emulateNetworkConditions', {
          offline: false,
          latency: 100,
          downloadThroughput: 600000,
          uploadThroughput: 80000,
        });
        await button(p, 'جاهز').click();
      }
      // A reconnect in the lobby may transfer host privileges to the other seat.
      await Promise.any([page, peer].map((p) => button(p, 'ابدأ اللعب').click({ timeout: 15000 })));
      for (let round = 1; round <= count; round++) {
        const match = page.getByTestId('match');
        await expect(match).toHaveAttribute('data-round', String(round), { timeout: 30000 });
        const option = (p: Page) => p.locator('.choices button').first();
        await expect(option(page)).toBeEnabled({ timeout: 12000 });
        if (round === 2) {
          const seat = await match.getAttribute('data-me'),
            deadline = await match.getAttribute('data-deadline'),
            score = await match.getAttribute('data-score');
          await disconnect!();
          await expect(page.getByTestId('match')).toHaveCount(0);

          await expect(match).toHaveAttribute('data-me', seat!, { timeout: 10000 });
          await expect(match).toHaveAttribute('data-score', score!);
          await expect(match).toHaveAttribute('data-deadline', deadline!);
        }
        await option(page).click();
        await expect(page.getByText('إجابتك اتسجلت')).toBeVisible({ timeout: 5000 });
        await option(peer).click({ timeout: 10000 });
      }
      await expect(page.getByRole('heading', { name: 'النتيجة' })).toBeVisible({ timeout: 35000 });
      await page.goto('/games/history');
      await expect(page.locator('a[href^="/results/"]')).toHaveCount(1);
    } finally {
      await peer.close();
      if (roomId) {
        const room = await db.gameRoom.findUnique({ where: { id: roomId } });
        await db.gameMatch.deleteMany({ where: { roomId } });
        await db.gameRoom.deleteMany({ where: { id: roomId } });
        if (room) await db.gameConfig.deleteMany({ where: { id: room.configId } });
      }
      await db.session.deleteMany({ where: { userId: { in: ids } } });
      await db.user.deleteMany({ where: { id: { in: ids } } });
      await db.$disconnect();
    }
  });
