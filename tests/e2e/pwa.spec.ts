import { randomUUIDv7 } from 'node:crypto';
import { defaults } from '../../packages/validation/src/notifications';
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

test('browser push requires consent and rolls back a rejected subscription', async ({ page }) => {
  const { t } = load('ar-EG');
  const publicKey = 'x'.repeat(87);
  const device = {
    endpoint: 'https://fcm.googleapis.com/lamma-synthetic-only',
    p256dh: 'b'.repeat(87),
    auth: 'a'.repeat(22),
  };
  const actions: unknown[] = [];
  let enabled = false;
  let rejectStop = false;
  await page.route('**/api/v1/auth/bootstrap*', (route) => route.fulfill({
    json: { requestId: randomUUIDv7(), data: { csrf: 'synthetic', authenticated: true, mock: true } },
  }));
  await page.route('**/api/v1/notifications', async (route) => {
    const requestId = randomUUIDv7();
    const request = route.request();
    if (request.method() === 'GET') {
      const data = { items: [], unread: 0, nextCursor: null, preferences: { ...defaults, push: enabled }, publicKey };
      return route.fulfill({ json: { requestId, data } });
    }
    expect(request.headers()['x-csrf-token']).toBe('synthetic');
    const intent = request.postDataJSON();
    actions.push(intent);
    if (actions.length === 1 || (intent.action === 'unsubscribe' && rejectStop)) return route.fulfill({
      status: 403, json: { requestId, error: { code: 'DENIED', messageKey: 'auth.DENIED' } },
    });
    enabled = intent.action === 'subscribe';
    return route.fulfill({ json: { requestId, data: { ok: true } } });
  });

  // Leave service worker registration and readiness real. No request reaches a push provider.
  await page.addInitScript(({ device, publicKey }) => {
    const calls: string[] = [];
    Object.assign(window, { pushCalls: calls });
    let subscribed = false;
    const subscription = {
      endpoint: device.endpoint,
      toJSON: () => ({ keys: { p256dh: device.p256dh, auth: device.auth } }),
      unsubscribe: async () => {
        calls.push('unsubscribe');
        subscribed = false;
        return true;
      },
    };
    Object.defineProperty(Notification, 'requestPermission', {
      value: async () => calls.push('permission') === 1 ? 'denied' : 'granted',
    });
    Object.defineProperty(ServiceWorkerRegistration.prototype, 'pushManager', {
      get(this: ServiceWorkerRegistration) {
        return {
          getSubscription: async () => subscribed ? subscription : null,
          subscribe: async (options: PushSubscriptionOptionsInit) => {
            if (!this.active || new URL(this.active.scriptURL).pathname !== '/sw.js' ||
              !options.userVisibleOnly || options.applicationServerKey !== publicKey) throw Error('Invalid push setup');
            calls.push('subscribe');
            subscribed = true;
            return subscription;
          },
        };
      },
    });
  }, { device, publicKey });

  const calls = () => page.evaluate(() => (window as Window & { pushCalls?: string[] }).pushCalls);
  await page.goto('/notifications');
  await page.locator('summary').filter({ hasText: t('n.prefs') }).click();
  const enable = page.getByRole('button', { name: t('n.push') });
  await expect(enable).toBeEnabled();
  expect(await calls()).toEqual([]);
  await enable.click();
  await expect(page.getByText(t('n.pushError'))).toBeVisible();
  expect(await calls()).toEqual(['permission']);
  expect(actions).toEqual([]);

  await enable.click();
  await expect.poll(calls).toEqual(['permission', 'permission', 'subscribe', 'unsubscribe']);
  await expect(page.getByText(t('n.pushError'))).toBeVisible();
  await enable.click();
  await page.getByRole('button', { name: t('n.stop') }).click();
  await expect(enable).toBeEnabled();
  expect(enabled).toBe(false);
  expect(actions).toEqual([
    { action: 'subscribe', device },
    { action: 'subscribe', device },
    { action: 'unsubscribe', endpoint: device.endpoint },
  ]);
  expect(await calls()).toEqual([
    'permission', 'permission', 'subscribe', 'unsubscribe', 'permission', 'subscribe', 'unsubscribe',
  ]);

  // A rejected opt-out must remain visible and retry the full device operation.
  await enable.click();
  const stop = page.getByRole('button', { name: t('n.stop') });
  await expect(stop).toBeEnabled();
  expect(enabled).toBe(true);
  const beforeStop = await calls();
  rejectStop = true;
  await stop.click();
  await expect(page.getByText(t('n.pushError'))).toBeVisible();
  await expect(stop).toBeEnabled();
  expect(enabled).toBe(true);
  expect(await calls()).toEqual(beforeStop);
  rejectStop = false;
  await stop.click();
  await expect(enable).toBeEnabled();
  expect(enabled).toBe(false);
  expect(await calls()).toEqual([...beforeStop!, 'unsubscribe']);
  expect(actions.slice(-2)).toEqual(Array(2).fill({ action: 'unsubscribe', endpoint: device.endpoint }));
});
