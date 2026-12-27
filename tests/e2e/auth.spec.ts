import { test, expect, type Page } from '@playwright/test';
import { visit } from './stable-navigation';
import { randomBytes } from 'node:crypto';
test.use({ baseURL: 'http://localhost:3000' });
const device = { viewport: { width: 390, height: 844 } };
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const field = (page: Page, name: string) => page.locator('input[name="' + name + '"]');
const signInForm = (page: Page, submit: string) =>
  page.locator('form').filter({ has: button(page, submit) });
test('Arabic account journey with recovery and another active browser', async ({
  page,
  browser,
}) => {
  test.setTimeout(300000);
  const suffix = randomBytes(5).toString('hex');
  const phone = '+2011' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
  const password = randomBytes(18).toString('hex');
  async function signIn(p: Page, value: string) {
    await p.goto('/login');
    const form = signInForm(p, 'تسجيل الدخول');
    await form.locator('input[name="phone"]').fill(phone);
    await form.locator('input[name="password"]').fill(value);
    await button(p, 'تسجيل الدخول').click();
    await p.waitForURL('**/home');
  }
  async function openDevices() {
    await link(page, 'الملف الشخصي').click();
    await link(page, 'الإعدادات').click();
    await link(page, 'الأمان').click();
    await link(page, 'الأجهزة ومفاتيح المرور').click();
  }
  async function confirm() {
    await expect(page.getByText(/ما تبعتش الكود/)).toBeVisible({ timeout: 20000 });
    await button(page, 'محاكاة إرسال الرسالة').click();
    await button(page, 'كمّل').click({ timeout: 15000 });
  }
  await page.goto('/');
  await link(page, 'إنشاء حساب').click();
  await expect(page.getByRole('heading', { name: 'أهلاً بيك في اللمة' })).toBeVisible({
    timeout: 20000,
  });
  await expect(field(page, 'phone')).toBeVisible({ timeout: 20000 });
  await page.screenshot({ path: 'test-results/welcome.png' });
  await field(page, 'phone').fill(phone);
  await button(page, 'كمّل بواتساب').click();
  await confirm();
  await expect(field(page, 'phone')).toHaveValue(phone, { timeout: 20000 });
  await expect(field(page, 'phone')).not.toBeEditable();
  for (const [name, value] of Object.entries({
    privateName: 'اسم تجريبي',
    displayName: 'نور',
    username: 'u' + suffix,
    birthDate: '2000-02-02',
    email: suffix + '@example.test',
    password,
    confirmPassword: password,
  }))
    await field(page, name).fill(value);
  await field(page, 'terms').check();
  await field(page, 'privacy').check();
  await button(page, 'إنشاء حساب').click();
  await button(page, 'تأكيد الإيميل').click({ timeout: 20000 });
  await button(page, 'تأكيد برسالة تجريبية').click();
  await expect(page.getByText('تم تأكيد الإيميل')).toBeVisible();
  await link(page, 'تخطي والذهاب للرئيسية').click();
  await openDevices();
  await button(page, 'تسجيل الخروج').click({ timeout: 20000 });
  await page.waitForURL('**/welcome');
  await signIn(page, password);
  const other = await browser.newPage(device);
  try {
    await signIn(other, password);
    await openDevices();
    await button(page, 'إنهاء الجلسة').click();
    await expect(page.getByText('تم إنهاء الجلسة')).toBeVisible();
    await other.goto('/settings/sessions');
    await expect(other.getByText('سجّل دخولك الأول.')).toBeVisible();
    await button(page, 'تسجيل الخروج').click();
    await page.waitForURL('**/welcome');
    await link(page, 'تسجيل الدخول').click();
    await link(page, 'نسيت كلمة السر؟').click();
    const retryRecovery = button(page, 'حاول تاني');
    await expect(field(page, 'phone').or(retryRecovery)).toBeVisible({ timeout: 30000 });
    if (await retryRecovery.isVisible()) await retryRecovery.click();
    await expect(field(page, 'phone')).toBeVisible({ timeout: 20000 });
    await field(page, 'phone').fill(phone);
    await button(page, 'كمّل بواتساب').click();
    await confirm();
    const replacement = randomBytes(22).toString('hex');
    await field(page, 'password').fill(replacement);
    await field(page, 'confirmPassword').fill(replacement);
    await button(page, 'تغيير كلمة السر').click();
    await expect(page.getByText(/الجهاز معروف/)).toBeVisible();
    await signIn(page, replacement);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
      options: {
        protocol: 'ctap2',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });
    try {
      await openDevices();
      await field(page, 'password').fill(replacement);
      await button(page, 'إضافة مفتاح مرور').click();
      await expect(page.getByText('تم حفظ مفتاح المرور')).toBeVisible({ timeout: 30000 });
      await button(page, 'تسجيل الخروج').click();
      await page.waitForURL('**/welcome');
      await link(page, 'تسجيل الدخول').click();
      await button(page, 'الدخول بمفتاح مرور').click();
      await page.waitForURL('**/home', { timeout: 30000 });
      await openDevices();
      await expect(page.getByText('الجهاز ده')).toBeVisible();
    } finally {
      await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId });
      await cdp.detach();
    }
  } finally {
    await other.close();
  }
});
test('missing proof, offline, English and retry states', async ({ page, context }) => {
  await page.goto('/register');
  await expect(page.getByText('ابدأ بتأكيد رقم الموبايل.')).toBeVisible({ timeout: 20000 });
  await button(page, 'English').click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByText('Start by verifying your phone number.')).toBeVisible({
    timeout: 20000,
  });
  await context.setOffline(true);
  await expect(page.getByText('You’re offline')).toBeVisible();
  await context.setOffline(false);
  await page.route('**/api/v1/auth/bootstrap*', (route) => route.abort(), { times: 1 });
  await visit(page, '/login');
  await button(page, 'Try again').click();
  await expect(signInForm(page, 'Sign in').locator('input[name="password"]')).toBeVisible();
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390);
});
