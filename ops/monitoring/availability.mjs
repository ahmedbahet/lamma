import { createServer } from 'node:http';
import { Buffer } from 'node:buffer';

const ports = { web: 3000, api: 4000, realtime: 4001 };
const metric = 'lamma_health_probe_success';

/** @param {string} service @param {string} url @param {number} timeout */
async function healthy(service, url, timeout) {
  try {
    const response = await fetch(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(timeout),
    });
    if (response.status !== 200 || !response.body) {
      await response.body?.cancel();
      return false;
    }
    const body = [];
    let bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.length;
      if (bytes > 1024) return false;
      body.push(chunk);
    }
    const health = JSON.parse(Buffer.concat(body).toString('utf8'));
    return health.status === 'ok' && health.service === service;
  } catch {
    return false;
  }
}

/** @param {typeof ports} [loopbackPorts] Test fixtures only. Scrapers cannot set destinations. */
export function createAvailabilityServer(loopbackPorts, timeout = 2000) {
  const targets = Object.entries(loopbackPorts ?? ports);
  async function scrape() {
    const results = await Promise.all(
      targets.map(([service, port]) =>
        healthy(service, `http://${loopbackPorts ? '127.0.0.1' : service}:${port}/health`, timeout),
      ),
    );
    return [
      `# HELP ${metric} Private health checks returning the expected service and OK status.`,
      `# TYPE ${metric} gauge`,
      ...targets.map(([service], i) => `${metric}{service="${service}"} ${Number(results[i])}`),
      `${metric}{service="core"} ${Number(results.every(Boolean))}`,
      '',
    ].join('\n');
  }

  /** @type {Promise<string> | undefined} */
  let pending;
  return createServer(async (request, response) => {
    if (request.method !== 'GET' || request.url !== '/metrics') {
      response.writeHead(404).end();
      return;
    }
    pending ??= scrape().finally(() => {
      pending = undefined;
    });
    const metrics = await pending;
    response
      .writeHead(200, {
        'Content-Type': 'text/plain; version=0.0.4; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      .end(metrics);
  });
}

if (import.meta.main) {
  if (process.argv[2] !== '--private') throw Error('Private monitoring network required');
  createAvailabilityServer().listen(9115, '0.0.0.0');
}
