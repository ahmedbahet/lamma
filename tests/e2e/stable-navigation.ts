import type { Page } from '@playwright/test';

// A cold Next dev route can trigger Fast Refresh in the outgoing document,
// interrupting a direct visit in WebKit and Firefox. Unload that document
// first, keeping the same page, cookies, storage and native sockets.
export async function visit(page: Page, ...args: Parameters<Page['goto']>) {
  const engine = page.context().browser()?.browserType().name();
  if ((engine === 'webkit' || engine === 'firefox') && page.url() !== 'about:blank') {
    await page.goto('about:blank', { waitUntil: 'commit' });
  }
  return page.goto(...args);
}
