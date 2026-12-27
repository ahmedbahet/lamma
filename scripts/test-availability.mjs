import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { createAvailabilityServer } from '../ops/monitoring/availability.mjs';

/** @param {import('node:test').TestContext} t @param {import('node:http').Server} server */
async function listen(t, server) {
  server.listen(0, '127.0.0.1');
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address !== 'string');
  return address.port;
}

test('private availability reports failures and recovery without leaking response data', async (t) => {
  let scenario = 'healthy';
  let requests = 0;
  /** @param {string} service */
  const fixture = (service) =>
    listen(
      t,
      createServer((req, res) => {
        requests++;
        assert.equal(req.method, 'GET');
        assert.equal(req.url, '/health');
        const body = JSON.stringify({ service, status: 'ok', detail: 'private-marker' });
        if (scenario === 'outage') {
          if (service === 'web') return res.writeHead(503).end(body);
          if (service === 'api') return res.destroy();
          return res.write('{');
        }
        if (scenario === 'invalid') {
          if (service === 'web') return res.end(body.replace('web', 'api'));
          if (service === 'api') return res.end(body.replace('ok', 'error'));
          return res.end('private-marker');
        }
        if (scenario === 'unexpected') {
          if (service === 'web') return res.writeHead(302, { Location: '/health' }).end();
          if (service === 'api') return res.end(body.padEnd(1025));
        }
        res.end(body);
      }),
    );
  const ports = {
    web: await fixture('web'),
    api: await fixture('api'),
    realtime: await fixture('realtime'),
  };
  const port = await listen(t, createAvailabilityServer(ports, 1000));
  const url = `http://127.0.0.1:${port}/metrics`;
  assert.equal((await fetch(url + '?target=ignored')).status, 404);
  assert.equal((await fetch(url, { method: 'POST' })).status, 404);
  assert.equal(requests, 0);

  /** @param {string} mode @param {number[]} expected */
  async function verify(mode, expected) {
    scenario = mode;
    const start = requests;
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /^text\/plain; version=0\.0\.4/);
    const text = await response.text();
    assert.doesNotMatch(text, /private-marker|127\.0\.0\.1/);
    assert.match(text, /^# TYPE lamma_health_probe_success gauge$/m);
    assert.deepEqual(
      text.split('\n').filter((line) => line && !line.startsWith('#')),
      ['web', 'api', 'realtime', 'core'].map(
        (service, i) => `lamma_health_probe_success{service="${service}"} ${expected[i]}`,
      ),
    );
    assert.equal(requests - start, 3);
    t.diagnostic(`${mode} [web, api, realtime, core] = ${expected.join(', ')}`);
  }

  await verify('healthy', [1, 1, 1, 1]);
  await verify('outage', [0, 0, 0, 0]);
  await verify('invalid', [0, 0, 0, 0]);
  await verify('unexpected', [0, 0, 1, 0]);
  await verify('recovered', [1, 1, 1, 1]);
});
