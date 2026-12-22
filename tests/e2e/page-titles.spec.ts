import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { load } from '../../packages/localization/src';

for (const route of ['home', 'games', 'discover', 'chats', 'notifications'] as const) {
  test(`localized document title on /${route}`, async ({ page }) => {
    await page.goto('/' + route);
    const ar = load('ar-EG').t;
    const en = load('en').t;
    await expect(page).toHaveTitle(`${ar(route)} · ${ar('brand')}`);
    const result = await new AxeBuilder({ page }).withRules(['document-title']).analyze();
    expect(result.violations).toEqual([]);
    if (route === 'chats') {
      const create = page.locator('main a[href="/groups/create"]');
      for (const [current, next] of [[ar, en], [en, ar]] as const) {
        await create.click({ trial: true, timeout: 10000 });
        await page.getByRole('button', { name: current('switchLanguage') }).click({ timeout: 10000 });
        await expect(page).toHaveTitle(`${next(route)} · ${next('brand')}`);
      }
      await create.click();
      await expect(page).toHaveURL(/\/groups\/create$/, { timeout: 60000 });
      return;
    }
    await page.getByRole('button', { name: ar('switchLanguage') }).press('Enter');
    await expect(page).toHaveTitle(`${en(route)} · ${en('brand')}`);
  });
}
