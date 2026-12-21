import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const events = new Map(),
  cached = new Map();
const origin = 'http://127.0.0.1:3000';
const self = {
  location: { origin },
  addEventListener: (key, handler) => events.set(key, handler),
  skipWaiting: async () => {},
  clients: { claim: async () => {} },
  caches: {
    keys: async () => [],
    open: async () => ({
      put: (key, value) => cached.set(key, value),
      match: (key) => cached.get(key),
    }),
  },
};
const page = { ok: true, headers: { get: (name) => (name === 'X-Lamma-Offline' ? '1' : null) } };
async function request(url, options) {
  if (url === '/offline') {
    assert.equal(options.credentials, 'omit');
    return page;
  }
  throw Error('offline');
}
runInNewContext(readFileSync(new URL('../apps/web/public/sw.js', import.meta.url), 'utf8'), {
  self,
  URL,
  fetch: request,
});
let result;
const capture = (promise) => {
  result = promise;
};
events.get('install')({ waitUntil: capture });
await result;
assert.deepEqual([...cached.keys()], ['/offline']);
for (const [path, method, mode, handled] of [
  ['/home', 'GET', 'navigate', true],
  ['/chats/private', 'GET', 'navigate', true],
  ['/api/v1/chats', 'GET', 'navigate', false],
  ['/api/v1/auth', 'POST', 'navigate', false],
  ['/private-media', 'GET', 'cors', false],
  ['https://other.invalid/', 'GET', 'navigate', false],
]) {
  result = undefined;
  events.get('fetch')({
    request: { url: new URL(path, origin).href, mode, method },
    respondWith: capture,
  });
  assert.equal(await result, handled ? page : undefined);
}
assert.deepEqual([...cached.keys()], ['/offline']);
assert.ok(events.has('push') && events.has('notificationclick'));
console.log('Offline service worker cache and navigation checks passed');
