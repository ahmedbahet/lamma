import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { GET } from '../../apps/web/app/offline/route';
import { load } from '../../packages/localization/src';

const ar = load('ar-EG').t;
const en = load('en').t;

for (const width of [320, 390, 1280]) {
  test(`offline navigation and keyboard recovery at ${width}px`, async ({ browser }) => {
    const worker = readFileSync('apps/web/public/sw.js');
    const response = GET();
    const html = await response.text();
    const server = createServer((req, res) => {
      if (req.url === '/sw.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript' }).end(worker);
      } else if (req.url === '/offline') {
        res.writeHead(response.status, Object.fromEntries(response.headers)).end(html);
      } else if (req.url === '/home') {
        res.writeHead(200, { 'Content-Type': 'text/html' }).end('<main id="online"></main>');
      } else {
        res.writeHead(404).end();
      }
    });
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      hasTouch: width < 500,
      reducedMotion: 'reduce',
    });
    try {
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      const address = server.address();
      if (!address || typeof address === 'string') throw Error('Missing fixture port');
      const origin = 'http://127.0.0.1:' + address.port;
      const page = await context.newPage();
      await page.goto(origin + '/home');
      await page.evaluate(async () => {
        await navigator.serviceWorker.register('/sw.js');
        await navigator.serviceWorker.ready;
      });
      await context.setOffline(true);
      const fallback = await page.goto(origin + '/chats/synthetic-private');
      expect(fallback?.fromServiceWorker()).toBe(true);
      await expect(page.locator('html')).toHaveAttribute('lang', 'ar-EG');
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(ar('brand'));
      await expect(page.getByText(ar('offline'), { exact: true })).toBeVisible();
      await expect(page.locator('p[lang="en"][dir="ltr"]')).toHaveText(en('offline'));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const retry = page.getByRole('link');
      await expect(retry).toHaveAccessibleName(ar('retry') + ' · ' + en('retry'));
      const box = await retry.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect(box?.width).toBeGreaterThanOrEqual(44);
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(result.violations.map((item) => item.id)).toEqual([]);
      expect(await page.evaluate(async () => {
        const entries = await Promise.all((await caches.keys()).map(async (key) =>
          (await (await caches.open(key)).keys()).map((request) => new URL(request.url).pathname),
        ));
        return entries.flat();
      })).toEqual(['/offline']);
      await page.keyboard.press('Tab');
      await expect(retry).toBeFocused();
      await context.setOffline(false);
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(origin + '/home');
      await expect(page.locator('#online')).toBeAttached();
    } finally {
      await context.close();
      server.closeAllConnections();
      server.close();
    }
  });
}
