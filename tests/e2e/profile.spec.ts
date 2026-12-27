import { test, expect } from '@playwright/test';
import { visit } from './stable-navigation';
import { randomBytes, createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { database } from '../../packages/database/src';
if (existsSync('.env')) process.loadEnvFile('.env');
test.use({ baseURL: 'http://localhost:3000' });
test('Arabic profile, privacy controls and photo editor on mobile', async ({ page, context }) => {
  test.setTimeout(240000);
  const db = database(),
    token = randomBytes(32).toString('base64url'),
    username = 'p' + randomBytes(6).toString('hex');
  const hash = createHash('sha256').update(token).digest('hex');
  const { id } = await db.user.create({
    data: {
      state: 'ACTIVE',
      profile: {
        create: {
          username,
          normalizedUsername: username,
          displayName: 'نور',
          privateName: 'اسم تجريبي',
          birthDate: new Date('2000-01-01'),
        },
      },
      sessions: {
        create: { tokenHash: hash, deviceHash: hash, expiresAt: new Date(Date.now() + 600000) },
      },
    },
  });
  const click = (name: string) =>
    page.getByRole('button', { name, exact: true }).click({ timeout: 30000 });
  const link = (name: string) =>
    page.getByRole('link', { name, exact: true }).click({ timeout: 30000 });
  try {
    await context.addCookies([
      { name: 'lamma', value: token, url: 'http://localhost:3000', httpOnly: true },
    ]);
    await page.goto('/profile/me');
    await expect(page.getByText('لسه مفيش صور')).toBeVisible({ timeout: 30000 });
    await link('عدّل ملفك');
    await page.locator('textarea').fill('أهلاً بيكم');
    await page.locator('select[name="fields.bio"]').selectOption('PUBLIC');
    await click('حفظ');
    await expect(page.getByText('اتحفظت التغييرات')).toBeVisible({ timeout: 15000 });
    await visit(page, '/u/' + username);
    await expect(page.getByText('أهلاً بيكم')).toBeVisible({ timeout: 30000 });
    await link('إدارة الصور');
    await click('أضف صورة');
    const png = Buffer.from(
      await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 320;
        c.height = 200;
        const ctx = c.getContext('2d')!;
        const g = ctx.createLinearGradient(0, 0, 320, 200);
        g.addColorStop(0, 'purple');
        g.addColorStop(1, 'gold');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 320, 200);
        return c.toDataURL().split(',')[1]!;
      }),
      'base64',
    );
    await page
      .locator('input[type=file]')
      .setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: png });
    await click('تدوير');
    await page.getByRole('slider').press('ArrowUp');
    await page.getByLabel('وصف الصورة').fill('ذكرى');
    await click('رفع الصورة');
    await expect(page.getByRole('img', { name: 'ذكرى' })).toBeVisible({ timeout: 60000 });
    await expect
      .poll(() =>
        page.locator('.editGrid img').evaluate((el) => (el as HTMLImageElement).naturalWidth),
      )
      .toBe(198);
    await page.screenshot({ path: 'test-results/gallery.png' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await click('حذف');
    await click('تأكيد الحذف');
    await expect(page.getByText('لسه مفيش صور')).toBeVisible();
    await context.setOffline(true);
    await expect(
      page.getByRole('status').filter({ hasText: /اتصال|إنترنت|أوفلاين|نت/ }),
    ).toBeVisible();
    await context.setOffline(false);
    await visit(page, '/u/absent');
    await expect(page.getByRole('alert').getByRole('button')).toBeVisible({ timeout: 15000 });
  } finally {
    await db.session.deleteMany({ where: { userId: id } });
    await db.$disconnect();
  }
});
