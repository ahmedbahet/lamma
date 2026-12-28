import { afterEach, expect, it, vi } from 'vitest';
import { acceptsWebOrigin, validWebOrigin } from '../../packages/config/src/web-origin';
import { socketOrigin } from '../../apps/web/features/realtime/socket-origin';
import { uploadHeaders } from '../../packages/api-client/src/profiles';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it('restricts a protected preview to its canonical HTTPS origin even in development', () => {
  const config = { WEB_URL: 'https://phone.example.invalid', NODE_ENV: 'development' };
  expect(validWebOrigin(config.WEB_URL)).toBe(true);
  expect(acceptsWebOrigin(config, config.WEB_URL)).toBe(true);
  for (const value of [
    'https://phone.example.invalid/',
    'https://user@host.invalid',
    'null',
    'https://*.invalid',
    'https://host.invalid?a=b',
    'http://host.invalid',
    'https://host.invalid/app',
  ]) {
    expect(validWebOrigin(value)).toBe(false);
  }
  for (const value of [undefined, 'http://127.0.0.1:3000', config.WEB_URL + '.invalid', 'null'])
    expect(acceptsWebOrigin(config, value)).toBe(false);
});
it('keeps local development separate from the routed socket and upload origin', async () => {
  const config = { WEB_URL: 'http://localhost:3000', NODE_ENV: 'development' };
  expect(acceptsWebOrigin(config, 'http://127.0.0.1:3000')).toBe(true);
  vi.stubEnv('NEXT_PUBLIC_REALTIME_URL', 'http://localhost:4001');
  expect(socketOrigin(new URL(config.WEB_URL))).toBe('http://localhost:4001');
  const url = new URL('https://phone.invalid');
  expect(socketOrigin(url)).toBe(url.origin);
  vi.stubGlobal('location', url);
  await expect(
    uploadHeaders('https://other.invalid/api/v1/media/uploads/' + crypto.randomUUID()),
  ).rejects.toThrow('UPLOAD');
});
