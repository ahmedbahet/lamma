import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { load } from '../../packages/localization/src';

for (const route of ['home', 'games', 'discover', 'chats'] as const) {
  test(`localized document title on /${route}`, async ({ page }) => {
    await page.goto('/' + route);
    const ar = load('ar-EG').t;
    const en = load('en').t;
    await expect(page).toHaveTitle(`${ar(route)} · ${ar('brand')}`);
    const result = await new AxeBuilder({ page }).withRules(['document-title']).analyze();
    expect(result.violations).toEqual([]);
    await page.getByRole('button', { name: ar('switchLanguage') }).press('Enter');
    await expect(page).toHaveTitle(`${en(route)} · ${en('brand')}`);
  });
}
