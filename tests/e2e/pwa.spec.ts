import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {load} from '../../packages/localization/src';
for(const route of ['home','games','discover','chats','notifications']){
  test('Arabic accessibility /'+route,async({page})=>{
    await page.goto('/'+route);
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('heading',{level:1}).first()).toBeVisible();
    const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
  });
}
test('install is user initiated and offline navigation serves only a generic page', async({page,context})=>{
  await page.goto('/home');
  await expect(page.locator('nav')).toBeVisible();
  await page.evaluate(async()=>{
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    const offer=Object.assign(new Event('beforeinstallprompt'),{prompt:async()=>{window.dispatchEvent(new Event('appinstalled'));}});
    window.dispatchEvent(offer);
  });
  const {t}=load('ar-EG');
  await page.getByRole('button',{name:t('installApp')}).click();
  await expect(page.getByText(t('installedApp'))).toBeVisible();
  await page.reload();
  const cached=await page.evaluate(async()=> (await (await caches.open('lamma-offline-v1')).keys()).map(r=>new URL(r.url).pathname));
  expect(cached).toEqual(['/offline']);
  await context.setOffline(true);
  await page.goto('/home');
  await expect(page.getByText(t('offline'),{exact:true})).toBeVisible();
  await context.setOffline(false);
  await page.getByRole('link',{name:/Try again/}).click();
  await expect(page.locator('nav')).toBeVisible();
});
