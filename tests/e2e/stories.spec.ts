import { randomBytes, createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { test, expect, type BrowserContext } from '@playwright/test';
import { visit } from './stable-navigation';
import { database } from '../../packages/database/src';
import { storyRetention } from '../../apps/api/src/stories/story-retention';

if (existsSync('.env')) process.loadEnvFile('.env');
const base = 'http://localhost:3000';

test('Arabic mobile story publishing, poll, private reply, insights and archive', async ({
  page,
  context,
  request,
}) => {
  test.setTimeout(180000);
  const db = database();
  const ids: string[] = [];
  async function account(browser: BrowserContext, name: string) {
    const username = 'p' + randomBytes(7).toString('hex');
    const token = randomBytes(32).toString('base64url');
    const hash = createHash('sha256').update(token).digest('hex');
    const { id } = await db.user.create({
      data: {
        state: 'ACTIVE',
        profile: {
          create: {
            username,
            normalizedUsername: username,
            displayName: name,
            privateName: 'Synthetic',
            birthDate: new Date('2000-01-01'),
          },
        },
        sessions: {
          create: {
            tokenHash: hash,
            deviceHash: hash,
            expiresAt: new Date(Date.now() + 600000),
          },
        },
      },
    });
    ids.push(id);
    await browser.addCookies([{ name: 'lamma', value: token, url: base, httpOnly: true }]);
    return id;
  }
  const peerContext = await context
    .browser()!
    .newContext({ viewport: { width: 390, height: 844 } });
  try {
    const owner = await account(context, 'نور تجريبي');
    const peer = await account(peerContext, 'صديق تجريبي');
    const pair = [owner, peer].sort();
    await db.friendship.create({ data: { lowId: pair[0]!, highId: pair[1]! } });
    await page.goto(base + '/home');
    await expect(page.getByText('نور تجريبي', { exact: true })).toBeVisible({ timeout: 30000 });
    await page.getByRole('link', { name: 'كل النشاط' }).click();
    await page.getByRole('button', { name: 'الأحدث الأول' }).click({ timeout: 30000 });
    await expect(page.getByRole('button', { name: 'الأحدث الأول' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.reload();
    await expect(page.getByRole('button', { name: 'الأحدث الأول' })).toHaveAttribute(
      'aria-pressed',
      'true',
      { timeout: 30000 },
    );
    await visit(page, base + '/home');
    await page.getByRole('link', { name: 'إضافة حالة' }).click();
    await page.getByLabel('نص الحالة').fill('حالة تجريبية');
    await page.getByLabel('ملصق', { exact: true }).selectOption('drawing');
    const canvas = page.getByLabel('ارسم الحالة', { exact: true });
    await canvas.focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: 'تراجع عن آخر خط' })).toBeEnabled();
    await page.getByLabel('ملصق', { exact: true }).selectOption('poll');
    await page.getByLabel('نص الملصق').fill('جاهز؟');
    await page.getByLabel('الاختيار الأول').fill('أيوه');
    await page.getByLabel('الاختيار التاني').fill('لأ');
    await page.getByRole('button', { name: 'انشر الحالة' }).click();
    const published = page.getByRole('link', { name: 'افتح الحالة' });
    await expect(published).toBeVisible({ timeout: 30000 });
    const path = (await published.getAttribute('href'))!;
    const storyId = path.split('/').at(-1)!;
    // Compile the dynamic Next route before Fast Refresh can interrupt the Home click.
    // The isolated request has no peer cookies and fetches only the page shell.
    expect(path).toMatch(/^\/stories\/view\/[0-9a-f-]{36}$/);
    const shell = await request.get(base + path, { maxRedirects: 0 });
    expect(shell.status()).toBe(200);
    expect((await shell.text()).includes('حالة تجريبية')).toBe(false);
    const viewer = await peerContext.newPage();
    await viewer.goto(base + '/home');
    const storyLink = viewer.getByRole('link', { name: 'نور تجريبي' });
    const endpoint = '/api/v1/stories/' + storyId;
    const reads: number[] = [];
    const routeResponses: number[] = [];
    let homeNavigations = 0;
    viewer.on('framenavigated', (frame) => {
      if (frame === viewer.mainFrame() && new URL(frame.url()).pathname === '/home') {
        homeNavigations++;
      }
    });
    let pageError = false;
    viewer.on('pageerror', () => {
      pageError = true;
    });
    viewer.on('response', (response) => {
      if (response.request().method() !== 'GET') return;
      const pathname = new URL(response.url()).pathname;
      if (pathname === path) routeResponses.push(response.status());
      if (pathname === endpoint) reads.push(response.status());
    });
    await expect(storyLink).toHaveAttribute('href', path, { timeout: 30000 });
    await storyLink.click({ timeout: 30000 });
    try {
      await expect(viewer.getByText('حالة تجريبية', { exact: true })).toBeVisible({ timeout: 30000 });
    } catch (error) {
      // Keep the failure diagnostic free of URLs, user content and session data.
      console.error('Story viewer', {
        reachedViewer: new URL(viewer.url()).pathname === path,
        homeNavigations,
        routeResponses,
        reads,
        pageError,
      });
      throw error;
    }
    expect(new URL(viewer.url()).pathname).toBe(path);
    expect(reads).toContain(200);
    await viewer.getByRole('button', { name: 'أيوه', exact: true }).click();
    await expect(viewer.getByRole('button', { name: 'أيوه', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await viewer.getByLabel('رد خاص').fill('رد تجريبي خاص');
    await viewer.getByRole('button', { name: 'ابعت الرد' }).click();
    await expect(viewer.getByRole('link', { name: 'افتح المحادثة' })).toBeVisible();
    await visit(page, base + '/stories/' + storyId + '/insights');
    await expect(page.getByText('صديق تجريبي', { exact: true })).toBeVisible({ timeout: 30000 });
    await db.story.update({
      where: { id: storyId },
      data: storyRetention(new Date(Date.now() - 86402000)),
    });
    const expired = viewer.waitForResponse(
      (response) =>
        response.url().endsWith('/api/v1/stories/' + storyId) &&
        response.request().method() === 'GET',
    );
    await viewer.reload();
    expect((await expired).status()).toBe(404);
    await expect(viewer.getByRole('dialog').getByRole('alert')).toContainText('الحالة مش متاحة.', {
      timeout: 30000,
    });
    await visit(page, base + '/stories/archive');
    await expect(page.getByText('حالة تجريبية', { exact: true })).toBeVisible({ timeout: 30000 });
    await page.getByRole('button', { name: 'احذف الحالة' }).click();
    await expect(page.getByText('الحالة اتحذفت')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  } finally {
    await peerContext.close();
    const users = { in: ids };
    await db.story.deleteMany({ where: { ownerId: users } });
    await db.conversation.deleteMany({ where: { creatorId: users } });
    await db.securityEvent.deleteMany({ where: { userId: users } });
    await db.session.deleteMany({ where: { userId: users } });
    await db.userProfile.deleteMany({ where: { userId: users } });
    await db.user.deleteMany({ where: { id: users } });
    await db.$disconnect();
  }
});
