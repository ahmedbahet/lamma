import { spawnSync } from 'node:child_process';
import { validWebOrigin } from '../packages/config/src/web-origin';

const { WEB_URL: origin, PHONE_HASH: hash } = process.env;
if (!origin || !validWebOrigin(origin) || !origin.startsWith('https:') || new URL(origin).port)
  throw Error('Set WEB_URL to one canonical HTTPS domain without a trailing slash or port.');
if (!hash || !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(hash))
  throw Error('Set PHONE_HASH with caddy hash-password.');
const env = {
  ...process.env,
  PHONE_HOST: new URL(origin).hostname,
  PHONE_PORT: '8787',
  PHONE_API_PORT: '4000',
  PHONE_SOCKET_PORT: '4001',
  PHONE_WEB_PORT: '3000',
};
const result = spawnSync(
  'caddy',
  ['run', '--adapter', 'caddyfile', '--config', 'ops/Caddyfile.phone'],
  {
    env,
    stdio: 'inherit',
  },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
