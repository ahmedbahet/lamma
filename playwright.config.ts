import { defineConfig } from '@playwright/test';
// Playwright matches project, file, suite and title. Select whole portable files,
// but only the independent journeys in files that also use CDP or install APIs.
const portableMobile = [
  /\b(?:competition|economy|notifications|p19-session[12]|page-titles|payments|profile|shell|social|stories)\.spec\.ts /,
  /\bauth\.spec\.ts missing proof, offline, English and retry states$/,
  /\bgames\.spec\.ts Arabic mobile Game Center validates an invitation code and opens the invite$/,
  /\bmessaging\.spec\.ts Arabic mobile message requests stay separate until the recipient accepts$/,
  /\bpwa\.spec\.ts Arabic accessibility \//,
];
const shard = process.env.LAMMA_E2E_SHARD;
if (shard !== undefined && shard !== '1' && shard !== '2' && shard !== '3') {
  throw new Error('Invalid Playwright shard');
}
export default defineConfig({
  shard: shard ? { current: Number(shard), total: 3 } : undefined,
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
      grep: portableMobile,
    },
    {
      name: 'firefox-mobile',
      // Firefox supports a touch viewport but not Playwright's isMobile emulation.
      use: { browserName: 'firefox', hasTouch: true },
      grep: [...portableMobile, /voice notes on mobile/],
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
