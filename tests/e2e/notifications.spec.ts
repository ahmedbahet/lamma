import AxeBuilder from '@axe-core/playwright';
import { load } from '../../packages/localization/src';
import { defaults } from '../../packages/validation/src/notifications';
import { test, expect } from '@playwright/test';
import { randomBytes, randomUUIDv7, createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { database } from '../../packages/database/src';
import { events } from '../../packages/event-contracts/src';
if (existsSync('.env')) process.loadEnvFile('.env');

test('Notifications heading stays accessible across inbox states and locales', async ({ page }) => {
  const ar = load('ar-EG').t;
  const en = load('en').t;
  let release!: () => void;
  const loading = new Promise<void>((resolve) => { release = resolve; });
  let denied = true;
  await page.route('**/api/v1/notifications', async (route) => {
    await loading;
    const requestId = randomUUIDv7();
    if (denied) {
      return route.fulfill({
        status: 403,
        json: { requestId, error: { code: 'DENIED', messageKey: 'auth.DENIED' } },
      });
    }
    const data = { items: [], unread: 0, nextCursor: null, preferences: defaults, publicKey: null };
    await route.fulfill({ json: { requestId, data } });
  });

  const main = page.getByRole('main');
  async function expectHeading(name: string) {
    await expect(page.locator('h1')).toHaveCount(1);
    const heading = main.getByRole('heading', { level: 1 });
    await expect(heading).toBeVisible();
    await expect(heading).toHaveAccessibleName(name);
  }
  async function checkHeadingRules() {
    const result = await new AxeBuilder({ page })
      .withRules(['page-has-heading-one', 'empty-heading', 'heading-order'])
      .analyze();
    expect(result.violations).toEqual([]);
  }

  await page.goto('/notifications');
  await expect(main.getByRole('status', { name: ar('loading') })).toBeVisible();
  await expectHeading(ar('notifications'));
  release();
  await expect(main.getByRole('alert')).toContainText(ar('auth.DENIED'));
  await expectHeading(ar('notifications'));
  await checkHeadingRules();

  await page.getByRole('button', { name: ar('switchLanguage') }).press('Enter');
  await expectHeading(en('notifications'));
  denied = false;
  await main.getByRole('button', { name: en('retry') }).click();
  await expect(main.getByText(en('n.empty'))).toBeVisible();
  await expectHeading(en('notifications'));
  await checkHeadingRules();
});

test('Arabic mobile inbox receives live login alerts, resyncs and saves settings', async ({
  page,
  context,
}) => {
  test.setTimeout(180000);
  const db = database(),
    token = randomBytes(32).toString('base64url');
  const hash = createHash('sha256').update(token).digest('hex');
  const { id } = await db.user.create({
    data: {
      state: 'ACTIVE',
      sessions: {
        create: { tokenHash: hash, deviceHash: hash, expiresAt: new Date(Date.now() + 600000) },
      },
    },
  });
  const login = () =>
    db.outboxEvent.create({
      data: {
        aggregateId: id,
        correlationId: randomUUIDv7(),
        eventType: events.newLogin,
        schemaVersion: 1,
        payload: {},
      },
    });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  try {
    await context.addCookies([
      { name: 'lamma', value: token, url: 'http://127.0.0.1:3000', httpOnly: true },
    ]);
    const connected = page.waitForEvent('websocket', {
      predicate: (ws) => ws.url().includes('/socket.io/'),
      timeout: 90000,
    });
    await page.goto('/notifications', { timeout: 90000 });
    await connected;
    await expect(page.getByText('لسه مفيش إشعارات')).toBeVisible({ timeout: 30000 });
    await login();
    await expect(page.locator('.noticeBadge')).toHaveText('1', { timeout: 20000 });
    await expect(page.getByText('تسجيل دخول جديد لحسابك')).toBeVisible();
    // A reconnect can refresh the inbox before the worker delivers the socket event.
    // Reading early suppresses that delivery. Verify both durable events before marking read.
    await expect
      .poll(() => db.userEvent.count({ where: { userId: id } }), { timeout: 15000 })
      .toBe(2);
    await page.screenshot({ path: 'test-results/notifications.png' });
    await button('تحديد كمقروء').click();
    await expect(page.locator('.noticeBadge')).toHaveCount(0);
    await button('مسح').click();
    await expect(page.getByText('لسه مفيش إشعارات')).toBeVisible();
    await context.setOffline(true);
    await expect(page.locator('.offline')).toBeVisible();
    await login();
    await expect
      .poll(() => db.userEvent.count({ where: { userId: id } }), { timeout: 15000 })
      .toBe(4);
    await context.setOffline(false);
    await expect(page.locator('.noticeBadge')).toHaveText('1', { timeout: 25000 });
    await expect(page.locator('.noticeList .card')).toHaveCount(1);
    await page.locator('summary').click();
    await page.locator('input[value=games]').uncheck();
    await page.locator('input[name=quiet]').check();
    await button('حفظ').click();
    await expect
      .poll(
        async () =>
          (await db.notificationPreference.findUnique({ where: { userId: id } }))?.settings,
      )
      .toMatchObject({ disabled: ['games'], quiet: { start: 1320, end: 420 } });
    await page.reload();
    await page.locator('summary').click();
    await expect(page.locator('input[value=games]')).not.toBeChecked();
    await expect(page.locator('input[value=security]')).toBeDisabled();
    await expect(page.getByText('إشعارات المتصفح مش متاحة دلوقتي.')).toBeVisible();
    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.getByText('New sign-in to your account')).toBeVisible();
    await context.clearCookies();
    await page.reload();
    await expect(page.getByText('سجّل دخولك الأول.')).toBeVisible({ timeout: 15000 });
  } finally {
    await context.setOffline(false);
    await db.outboxEvent.deleteMany({ where: { aggregateId: id } });
    await db.securityEvent.deleteMany({ where: { userId: id } });
    await db.session.deleteMany({ where: { userId: id } });
    await db.user.delete({ where: { id } });
    await db.$disconnect();
  }
});
