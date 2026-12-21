import {test,expect} from '@playwright/test';
for (const host of ['WEB_HOST','ADMIN_HOST']) test('private staging '+host,async ({page})=>{
  const origin='https://'+process.env[host];
  const health=await page.request.get(origin+'/health');
  expect(health.ok()).toBe(true);
  expect((await health.json()).service).toBe(host==='WEB_HOST'?'web':'admin');
  const response=await page.goto(origin);
  expect(response?.ok()).toBe(true);
  expect(response?.headers()['content-security-policy']).toContain('nonce-');
  await expect(page.locator('body')).toBeVisible();
  if(host==='WEB_HOST'){
    const auth=await page.request.get(origin+'/api/v1/auth/bootstrap');
    expect(auth.ok()).toBe(true);
    expect((await auth.json()).data.mock).toBe(false);
  }
});
