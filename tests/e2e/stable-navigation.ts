import { test as base, type Page } from '@playwright/test';

// Next dev can reload the outgoing document when a new route compiles. Keep
// that developer channel local to the fixture. Socket.IO stays on the wire.
export async function isolateFastRefresh(page: Page) {
  await page.routeWebSocket(/^ws:\/\/(?:localhost|127\.0\.0\.1):3000\/_next\/hmr(?:\?|$)/, () => {
    // An open socket without a server connection prevents reconnect loops.
  });
}

export const test = base.extend({
  page: async ({ page, browserName }, use) => {
    if (browserName === 'webkit' || browserName === 'firefox') await isolateFastRefresh(page);
    await use(page);
  },
});
