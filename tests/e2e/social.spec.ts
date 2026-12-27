import { test, expect } from '@playwright/test';
import { visit } from './stable-navigation';
import { randomBytes, createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { database } from '../../packages/database/src';
if (existsSync('.env')) process.loadEnvFile('.env');
test('Arabic mobile discovery, community creation and search', async ({ page, context }) => {
  test.setTimeout(180000);
  const db = database(),
    token = randomBytes(32).toString('base64url'),
    hash = createHash('sha256').update(token).digest('hex'),
    username = 's' + randomBytes(6).toString('hex');
  const { id } = await db.user.create({
    data: {
      state: 'ACTIVE',
      profile: {
        create: {
          username,
          normalizedUsername: username,
          displayName: 'نور تجريبي',
          privateName: 'خاص',
          birthDate: new Date('2000-01-01'),
          interests: ['social-e2e-unique'],
        },
      },
      sessions: {
        create: { tokenHash: hash, deviceHash: hash, expiresAt: new Date(Date.now() + 600000) },
      },
    },
  });
  const peerToken = randomBytes(32).toString('base64url'),
    peerHash = createHash('sha256').update(peerToken).digest('hex'),
    peerUsername = 's' + randomBytes(6).toString('hex');
  const peer = await db.user.create({
    data: {
      state: 'ACTIVE',
      profile: {
        create: {
          username: peerUsername,
          normalizedUsername: peerUsername,
          displayName: 'صديق تجريبي',
          privateName: 'خاص',
          birthDate: new Date('2000-01-01'),
          interests: ['social-e2e-unique'],
          privacy: { create: { fields: { interests: 'PUBLIC' } } },
        },
      },
      sessions: {
        create: {
          tokenHash: peerHash,
          deviceHash: peerHash,
          expiresAt: new Date(Date.now() + 600000),
        },
      },
    },
  });
  try {
    await context.addCookies([
      { name: 'lamma', value: token, url: 'http://localhost:3000', httpOnly: true },
    ]);
    await page.goto('http://localhost:3000/discover');
    await expect(page.getByRole('heading', { name: 'اكتشف' })).toBeVisible({ timeout: 30000 });
    await page.getByLabel('الاهتمام').fill('social-e2e-unique');
    const discovery = page.waitForResponse(
      (r) =>
        r.url().includes('/api/v1/discover/users?') &&
        r.url().includes('interest=social-e2e-unique'),
    );
    await page.getByRole('button', { name: 'بحث', exact: true }).click();
    const response = await discovery;
    expect(response.status()).toBe(200);
    expect((await response.json()).data.data.map((v: { userId: string }) => v.userId)).toContain(
      peer.id,
    );
    const peerCard = page.locator('section.card').filter({ hasText: 'صديق تجريبي' });
    await expect(peerCard).toBeVisible({ timeout: 30000 });
    await peerCard.getByRole('button', { name: 'طلب صداقة' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'تم الحفظ' })).toBeVisible();
    await visit(page, 'http://localhost:3000/people');
    await expect(page.getByRole('heading', { name: 'اكتشف' })).toBeVisible({ timeout: 30000 });
    await visit(page, 'http://localhost:3000/communities/create');
    await page.getByLabel('الاسم', { exact: true }).fill('نادي تجريبي');
    await page.getByLabel('الوصف').fill('أهلاً');
    await page.getByRole('button', { name: 'إنشاء مجتمع', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'تم الحفظ' })).toBeVisible({
      timeout: 30000,
    });
    await visit(page, 'http://localhost:3000/search');
    await page.getByRole('textbox', { name: 'البحث', exact: true }).fill('نادي تجريبي');
    await page.getByRole('button', { name: 'البحث', exact: true }).click();
    await expect(page.getByRole('link', { name: 'نادي تجريبي' })).toBeVisible({ timeout: 30000 });
    await page.getByRole('link', { name: 'نادي تجريبي' }).click();
    await expect(page.getByRole('heading', { name: 'نادي تجريبي' })).toBeVisible({
      timeout: 30000,
    });
    await page.getByLabel('اكتب منشورك').fill('أهلاً بالمجتمع');
    await page.getByRole('button', { name: 'انشر', exact: true }).click();
    await expect(page.getByText('أهلاً بالمجتمع', { exact: true })).toBeVisible({ timeout: 30000 });
    await context.addCookies([
      { name: 'lamma', value: peerToken, url: 'http://localhost:3000', httpOnly: true },
    ]);
    await visit(page, 'http://localhost:3000/friends/requests');
    const requestCard = page.locator('section.card').filter({ hasText: 'نور تجريبي' });
    await expect(requestCard).toBeVisible({ timeout: 30000 });
    await requestCard.getByRole('button', { name: 'قبول', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'تم الحفظ' })).toBeVisible({
      timeout: 30000,
    });
    await visit(page, 'http://localhost:3000/friends');
    await expect(page.getByText('نور تجريبي')).toBeVisible({ timeout: 30000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await context.setOffline(true);
    await expect(page.getByRole('status').filter({ hasText: /إنترنت|اتصال/ })).toBeVisible();
  } finally {
    await context.setOffline(false);
    const userIds = [id, peer.id];
    await db.securityEvent.deleteMany({ where: { userId: { in: userIds } } });
    await db.session.deleteMany({ where: { userId: { in: userIds } } });
    await db.userProfile.deleteMany({ where: { userId: { in: userIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  }
});
