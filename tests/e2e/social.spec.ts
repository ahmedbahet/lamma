import { test, expect } from '@playwright/test';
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
        },
      },
      sessions: {
        create: { tokenHash: hash, deviceHash: hash, expiresAt: new Date(Date.now() + 600000) },
      },
    },
  });
  try {
    await context.addCookies([
      { name: 'lamma', value: token, url: 'http://localhost:3000', httpOnly: true },
    ]);
    await page.goto('http://localhost:3000/discover');
    await expect(page.getByRole('heading', { name: 'اكتشف' })).toBeVisible({ timeout: 30000 });
    await page.goto('http://localhost:3000/communities/create');
    await page.getByLabel('الاسم', { exact: true }).fill('نادي تجريبي');
    await page.getByLabel('الوصف').fill('أهلاً');
    await page.getByRole('button', { name: 'إنشاء مجتمع', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'تم الحفظ' })).toBeVisible({
      timeout: 30000,
    });
    await page.goto('http://localhost:3000/search');
    await page.getByLabel('البحث', { exact: true }).fill('نادي تجريبي');
    await page.getByRole('button', { name: 'البحث', exact: true }).click();
    await expect(page.getByRole('link', { name: 'نادي تجريبي' })).toBeVisible({ timeout: 30000 });
    await page.getByRole('link', { name: 'نادي تجريبي' }).click();
    await expect(page.getByRole('heading', { name: 'نادي تجريبي' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await context.setOffline(true);
    await expect(page.getByRole('status').filter({ hasText: /إنترنت|اتصال/ })).toBeVisible();
  } finally {
    await db.session.deleteMany({ where: { userId: id } });
    await db.$disconnect();
  }
});
