import { test, expect } from '@playwright/test';
test('navigates the Arabic shell and remembers English, theme and system preference', async ({
  page,
  context,
}) => {
  await page.goto('/');
  const root = page.locator('html');
  await expect(root).toHaveAttribute('dir', 'rtl');
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('nav a')).toHaveCount(5);
  await expect(page.locator('nav')).toHaveCSS('position', 'fixed');
  await expect(page.locator('h1')).toHaveText('الرئيسية');
  await page.screenshot({ path: 'test-results/ar-mobile.png' });
  for (const key of ['games', 'discover', 'dating', 'chats', 'home']) {
    const link = page.locator('nav a[href="/' + key + '"]');
    await link.click();
    await page.waitForURL('**/' + key, { timeout: 30000 });
    await expect(link).toHaveAttribute('aria-current', 'page', { timeout: 20000 });
    await expect(page.locator('h1')).toHaveText((await link.textContent())!);
  }
  await page.getByRole('combobox').selectOption('light');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(246, 244, 251)');
  await page.getByRole('button', { name: 'English' }).click();
  await page.reload();
  await expect(root).toHaveAttribute('lang', 'en');
  await expect(root).toHaveAttribute('dir', 'ltr');
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('h1')).toHaveText('Home');
  await page.setViewportSize({ width: 1366, height: 850 });
  await expect(page.locator('nav')).toHaveCSS('flex-direction', 'column');
  await page.screenshot({ path: 'test-results/en-desktop.png' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByRole('combobox').selectOption('system');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(16, 13, 22)');
  await context.setOffline(true);
  await expect(page.getByRole('status').filter({ hasText: 'offline' })).toBeVisible();
  await context.setOffline(false);
});
