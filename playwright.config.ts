import { defineConfig } from '@playwright/test';
const shard = process.env.LAMMA_E2E_SHARD;
if (shard !== undefined && shard !== '1' && shard !== '2') {
  throw new Error('Invalid Playwright shard');
}
export default defineConfig({
  shard: shard ? { current: Number(shard), total: 2 } : undefined,
  testDir: 'tests/e2e',
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: 'http://127.0.0.1:3000',
    viewport: { width: 390, height: 844 },
  },
  projects: [
    {
      name: 'chromium',
      use: { channel: process.platform === 'win32' ? 'msedge' : undefined },
    },
    {
      name: 'webkit-voice',
      use: { browserName: 'webkit' },
      testMatch: '**/messaging.spec.ts',
      grep: /voice notes on mobile/,
    },
    {
      name: 'webkit-mobile',
      use: { browserName: 'webkit', isMobile: true, hasTouch: true },
      testMatch: '**/page-titles.spec.ts',
    },
    {
      name: 'firefox-mobile',
      // Firefox supports a touch viewport but not Playwright's isMobile emulation.
      use: { browserName: 'firefox', hasTouch: true },
      testMatch: '**/page-titles.spec.ts',
    },
  ],
  webServer: [
    {
      command: 'pnpm --filter @lamma/game-runtime dev',
      url: 'http://127.0.0.1:4002/health',
      timeout: 120000,
    },
    {
      command: 'pnpm --filter @lamma/realtime dev',
      url: 'http://127.0.0.1:4001/health',
      timeout: 120000,
    },
    {
      command: 'pnpm --filter @lamma/worker dev',
      url: 'http://127.0.0.1:4003/health',
      timeout: 120000,
    },
    {
      command: 'pnpm --filter @lamma/media-worker dev',
      url: 'http://127.0.0.1:4004/health',
      timeout: 120000,
    },
    {
      command: 'pnpm --filter @lamma/api dev',
      url: 'http://127.0.0.1:4000/health',
      timeout: 120000,
      reuseExistingServer: false,
    },
    {
      command: 'pnpm --filter @lamma/web dev',
      url: 'http://127.0.0.1:3000/health',
      timeout: 120000,
      reuseExistingServer: false,
    },
  ],
});
