import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { visit } from './stable-navigation';
import { database } from '../../packages/database/src';
import { digest } from '../../apps/api/src/auth/challenge.service';
import { settingsCopy, supportCopy } from '../../packages/localization/src';

if (existsSync('.env')) process.loadEnvFile('.env');
test.use({ baseURL: 'http://localhost:3000' });

test('Arabic settings and support save changes through the real app', async ({ page, context }) => {
  test.setTimeout(120_000);
  const db = database();
  const token = randomBytes(32).toString('base64url');
  const username = 'p' + randomBytes(8).toString('hex');
  const account = await db.user.create({
    data: {
      state: 'ACTIVE',
      profile: { create: { username, normalizedUsername: username, displayName: 'حساب تجريبي',
        privateName: 'اسم تجريبي', birthDate: new Date('2000-01-01') } },
      sessions: { create: { tokenHash: digest(token), deviceHash: digest(username),
        expiresAt: new Date(Date.now() + 600_000) } },
    },
    select: { id: true },
  });
  try {
    await context.addCookies([{ name: 'lamma', value: token, url: 'http://localhost:3000', httpOnly: true }]);
    const settings = settingsCopy['ar-EG'];
    const support = supportCopy['ar-EG'];
    await page.goto('/settings');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.getByRole('link', { name: settings.friends, exact: true }).click();
    const preference = page.getByLabel(settings.friendRequestPolicy);
    await expect(preference).toHaveValue('ANYONE', { timeout: 30_000 });
    await preference.selectOption('NONE');
    await expect(preference).toHaveValue('NONE');
    await page.reload();
    await expect(preference).toHaveValue('NONE', { timeout: 30_000 });
    await visit(page, '/settings/support');
    await page.getByLabel(support.search).fill('الاعتراض على دفعة');
    await expect(page.getByText('الاعتراض على دفعة', { exact: true }).first()).toBeVisible();
    await page.getByLabel(support.subject).fill('تذكرة تجريبية');
    await page.getByLabel(support.body).fill('تفاصيل تجريبية');
    await page.getByRole('button', { name: support.send, exact: true }).click();
    await expect(page.getByRole('heading', { name: 'تذكرة تجريبية' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(support.statuses.OPEN, { exact: true })).toBeVisible();
    await expect(page.getByText('تفاصيل تجريبية', { exact: true })).toBeVisible();
  } finally {
    await db.session.deleteMany({ where: { userId: account.id } });
    await db.userProfile.deleteMany({ where: { userId: account.id } });
    await db.user.deleteMany({ where: { id: account.id } });
    await db.$disconnect();
  }
});
