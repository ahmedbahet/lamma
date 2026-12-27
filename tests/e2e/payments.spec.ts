import { randomBytes } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { visit } from './stable-navigation';
import { load, paymentCopy } from '../../packages/localization/src';

test.use({ baseURL: 'http://localhost:3000' });

test('Arabic mobile mock checkout, Plus billing and refunded benefits', async ({
  page,
  context,
  browserName,
  request,
}) => {
  test.setTimeout(180_000);
  const c = paymentCopy['ar-EG'];
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const link = (name: string) => page.getByRole('link', { name, exact: true });
  const field = (name: string) => page.locator('input[name="' + name + '"]');
  const suffix = randomBytes(5).toString('hex');
  const phone = '+2011' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
  const password = randomBytes(18).toString('hex');

  if (browserName === 'webkit') {
    // Compile the hard redirect destination before the registration document exists.
    // Playwright's request fixture has its own cookie jar. Only the app can navigate the page.
    const onboarding = await request.get('/onboarding', { maxRedirects: 0 });
    expect(onboarding.status()).toBe(200);
  }
  await page.goto('/welcome');
  await field('phone').fill(phone);
  await button('كمّل بواتساب').click();
  await button('محاكاة إرسال الرسالة').click();
  await button('كمّل').click();
  await expect(field('phone')).toBeVisible();
  await expect(field('phone')).not.toBeEditable();
  for (const [name, value] of Object.entries({
    privateName: 'اسم تجريبي',
    displayName: 'نور',
    username: 'p' + suffix,
    birthDate: '2000-02-02',
    email: suffix + '@example.test',
    password,
    confirmPassword: password,
  })) {
    await field(name).fill(value);
  }
  await field('terms').check();
  await field('privacy').check();
  // Separate native validation and account creation from the email challenge.
  expect(await field('privacy').evaluate((input: HTMLInputElement) => input.form?.checkValidity())).toBe(true);
  const [registered] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname === '/api/v1/auth/register',
    ),
    button('إنشاء حساب').click(),
  ]);
  expect(registered.status()).toBeGreaterThanOrEqual(200);
  expect(registered.status()).toBeLessThan(300);
  await page.waitForURL('**/onboarding');
  await button('تأكيد الإيميل').click();
  await button('تأكيد برسالة تجريبية').click();
  await expect(page.getByText('تم تأكيد الإيميل')).toBeVisible();

  await visit(page, '/checkout');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await button(c.continue).click();
  await page.waitForURL('**/checkout?mockOrder=*');
  const creditOrder = new URL(page.url()).searchParams.get('mockOrder');
  expect(creditOrder).toBeTruthy();
  await visit(page, '/orders?order=' + creditOrder + '&success=true');
  await expect(page.getByRole('status').filter({ hasText: c.states.PENDING })).toBeVisible();
  await link(c.continue).click();
  await button(c.pay).click();
  await page.waitForURL('**/orders?order=*');
  await expect(page.getByRole('status').filter({ hasText: c.states.PAID })).toBeVisible();
  if (process.env.CI)
    await expect(page.getByText(c.receipts, { exact: true })).toBeVisible({ timeout: 25_000 });

  await link(c.title.plus).click();
  await link(c.products.plus_monthly).click();
  await button(c.continue).click();
  await page.waitForURL('**/checkout?mockOrder=*');
  const plusOrder = new URL(page.url()).searchParams.get('mockOrder');
  expect(plusOrder).toBeTruthy();
  await button(c.pay).click();
  await page.waitForURL('**/orders?order=*');
  await link(c.title.billing).click();
  await expect(page.getByRole('heading', { name: c.membership.ACTIVE })).toBeVisible();
  await button(c.stopRenewing).click();
  await expect(page.getByText(c.renewalStopped)).toBeVisible();
  await button(c.applyAppearance).click();
  await expect(button(c.hideAppearance)).toBeVisible();
  await visit(page, '/profile/me');
  await expect(page.locator('.cosmetic-theme-plus')).toBeVisible();

  await visit(page, '/orders?order=' + plusOrder);
  await button(c.refund).click();
  await expect(page.getByRole('status').filter({ hasText: c.states.REFUNDED })).toBeVisible();
  await link(c.title.billing).click();
  await expect(page.getByRole('heading', { name: c.membership.EXPIRED })).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText(load('ar-EG').t('offline'), { exact: true })).toBeVisible();
  await context.setOffline(false);
});
