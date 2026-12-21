import { defineConfig } from '@playwright/test';
import { randomBytes, randomUUIDv7 } from 'node:crypto';
import { resolve } from 'node:path';

const cwd = resolve(import.meta.dirname, '../..');
const admin = 'http://localhost:3001';
const api = 'http://127.0.0.1:4000';
// The test worker and API share one ephemeral authenticator seed for this run.
const id = (process.env.P20_TEST_ID ??= randomUUIDv7());
const seed = (process.env.P20_TEST_SEED ??= randomBytes(20).toString('base64'));
export default defineConfig({
  testMatch: 'admin.pw.ts',
  workers: 1,
  timeout: 180000,
  expect: { timeout: 20000 },
  reporter: 'line',
  use: {
    baseURL: admin,
    viewport: { width: 390, height: 844 },
    channel: process.platform === 'win32' ? 'msedge' : undefined,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
  webServer: [
    {
      cwd,
      command: 'node --env-file=.env --import tsx apps/api/src/main.ts',
      url: api + '/health',
      timeout: 150000,
      env: {
        NODE_ENV: 'development',
        ADMIN_URL: admin,
        API_URL: api,
        STAFF_TOTP_KEYS: JSON.stringify({ [id]: seed }),
        VERIFICATION_PROVIDER: 'mock',
        PAYMENT_PROVIDER: 'mock',
        AGE_ASSURANCE_PROVIDER: 'mock',
        EMAIL_PROVIDER: 'local',
      },
    },
    {
      cwd,
      command:
        'node apps/admin/node_modules/next/dist/bin/next start apps/admin --hostname 127.0.0.1 --port 3001',
      url: 'http://127.0.0.1:3001/health',
      timeout: 90000,
    },
  ],
});
