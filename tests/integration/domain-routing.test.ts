import { execFileSync, spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer, request, type Server, type IncomingHttpHeaders } from 'node:http';
import { it, expect, vi } from 'vitest';
import { fixture } from './profile-fixture';
import { PasswordService } from '../../apps/api/src/auth/password.service';
import { protectPhone } from '../../apps/api/src/auth/phone';
import { attach, userRoom } from '../../apps/realtime/src/gateway';
import { connect } from '../../apps/realtime/src/test-client';
import { storage } from '../../packages/config/src/storage';

async function listen(server: Server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('No loopback port');
  return address.port;
}
const binary = process.env.LAMMA_CADDY_BIN;
it.skipIf(!binary && !process.env.CI)(
  'routes a protected HTTPS origin through Caddy to login, sockets and quarantine',
  async () => {
    if (
      !binary ||
      process.env.NODE_ENV === 'production' ||
      process.env.VERIFICATION_PROVIDER !== 'mock'
    )
      throw Error('Requires Caddy and disposable mock services');
    for (const name of ['DATABASE_URL', 'REDIS_URL', 'STORAGE_ENDPOINT']) {
      if (!['localhost', '127.0.0.1'].includes(new URL(process.env[name]!).hostname))
        throw Error('Requires loopback');
    }
    const host = 'phone.invalid',
      origin = 'https://' + host;
    vi.stubEnv('WEB_URL', origin);
    const secret = randomBytes(24).toString('hex');
    const hash = execFileSync(binary, ['hash-password'], {
      input: secret + '\n',
      encoding: 'utf8',
    }).trim();
    const headers = {
      host,
      'x-forwarded-proto': 'https',
      authorization: 'Basic ' + Buffer.from('preview:' + secret).toString('base64'),
    };
    const f = await fixture(),
      realtime = createServer();
    const web = createServer((req, res) => {
      if (
        req.headers.authorization ||
        req.headers.forwarded ||
        req.headers['cf-access-jwt-assertion'] ||
        req.headers.cookie?.includes('CF_Authorization')
      ) {
        res.writeHead(400).end();
        return;
      }
      res
        .writeHead(302, {
          location: req.headers['x-forwarded-proto'] + '://' + req.headers.host + '/home',
        })
        .end();
    });
    const reservation = createServer();
    const port = await listen(reservation);
    await new Promise<void>((resolve) => reservation.close(() => resolve()));
    const env = {
      ...process.env,
      PHONE_HOST: host,
      PHONE_HASH: hash,
      PHONE_PORT: String(port),
      PHONE_API_PORT: new URL(f.base).port,
      PHONE_SOCKET_PORT: String(await listen(realtime)),
      PHONE_WEB_PORT: String(await listen(web)),
    };
    const gateway = attach(realtime, f.db, process.env.REDIS_URL!);
    const proxy = spawn(
      binary,
      ['run', '--adapter', 'caddyfile', '--config', 'ops/Caddyfile.phone'],
      { env, stdio: 'ignore' },
    );
    let userId: string | undefined, key: string | undefined;
    function send(
      path: string,
      extra: Record<string, string> = {},
      body?: Buffer,
      method = body ? 'POST' : 'GET',
    ) {
      return new Promise<{
        status: number | undefined;
        headers: IncomingHttpHeaders;
        body: string;
      }>((resolve, reject) => {
        const req = request(
          {
            hostname: '127.0.0.1',
            port,
            path,
            method,
            headers: {
              ...headers,
              origin,
              ...extra,
              ...(body ? { 'content-length': String(body.length) } : {}),
            },
          },
          (res) => {
            let data = '';
            res.setEncoding('utf8');
            res.on('data', (chunk) => {
              data += chunk;
            });
            res.on('end', () =>
              resolve({ status: res.statusCode, headers: res.headers, body: data }),
            );
          },
        );
        req.on('error', reject);
        req.end(body);
      });
    }
    try {
      await vi.waitFor(
        async () => {
          expect((await send('/', { host: 'other.invalid' })).status).toBe(421);
        },
        { timeout: 5000, interval: 100 },
      );
      expect((await send('/', { 'x-forwarded-proto': 'http' })).status).toBe(403);
      expect((await send('/', { origin: 'https://other.invalid' })).status).toBe(403);
      expect((await send('/', { authorization: '' })).status).toBe(401);
      for (const path of ['/api/v1/admin/session', '/admin', '/health', '/metrics'])
        expect((await send(path)).status).toBe(404);
      const redirect = await send('/', {
        forwarded: 'proto=http',
        'cf-access-jwt-assertion': 'synthetic',
        cookie: 'CF_Authorization=synthetic',
      });
      expect(redirect.headers.location).toBe(origin + '/home');
      const account = await f.account();
      userId = account.id;
      const password = randomBytes(20).toString('base64url');
      const phone = '+2010' + String(randomBytes(4).readUInt32BE() % 100000000).padStart(8, '0');
      await f.db.authIdentity.create({
        data: { userId, kind: 'phone', ...protectPhone(phone), verifiedAt: new Date() },
      });
      await f.db.passwordCredential.create({
        data: {
          userId,
          hash: await new PasswordService({ contains: async () => false }).hash(password),
        },
      });
      const bootstrap = '/api/v1/auth/bootstrap';
      const before = await send(bootstrap);
      expect(before.status).toBe(200);
      function cookies(result: typeof before, count: number) {
        const values = result.headers['set-cookie'] ?? [];
        expect(values.length).toBe(count);
        expect(
          values.every(
            (v) =>
              v.includes('; Secure') &&
              v.includes('; HttpOnly') &&
              v.includes('; SameSite=Lax') &&
              !v.includes('Domain='),
          ),
        ).toBe(true);
        return values.map((v) => v.split(';')[0]).join('; ');
      }
      const json = { 'content-type': 'application/json' };
      const login = await send(
        '/api/v1/auth/login',
        { ...json, cookie: cookies(before, 2), 'x-csrf-token': JSON.parse(before.body).data.csrf },
        Buffer.from(JSON.stringify({ phone, password })),
      );
      expect(login.status).toBe(200);
      const cookie = cookies(login, 1);
      expect(before.headers['set-cookie']?.some((v) => v.startsWith(cookie + ';'))).toBe(false);
      const current = JSON.parse((await send(bootstrap, { cookie })).body).data;
      expect(current.authenticated).toBe(true);
      const socket = connect('http://127.0.0.1:' + port, cookie, origin, headers);
      try {
        await new Promise<void>((resolve, reject) => {
          socket.once('connect', resolve);
          socket.once('connect_error', () => reject(Error('Routed socket refused')));
        });
        await vi.waitFor(() =>
          expect(gateway.io.sockets.sockets.get(socket.id!)?.rooms.has(userRoom(account.id))).toBe(
            true,
          ),
        );
      } finally {
        socket.close();
      }
      const csrf = { 'x-csrf-token': current.csrf };
      const bytes = Buffer.from('89504e470d0a1a0a', 'hex');
      const ticket = await send(
        '/api/v1/media/uploads',
        { ...json, ...csrf, cookie },
        Buffer.from(JSON.stringify({ bytes: bytes.length, idempotencyKey: randomUUID() })),
      );
      expect(ticket.status).toBe(200);
      const { id, url } = JSON.parse(ticket.body).data;
      const path = '/api/v1/media/uploads/' + id;
      key = 'quarantine/' + id;
      expect(url === origin + path).toBe(true);
      const upload = { cookie, 'if-none-match': '*', 'content-type': 'application/octet-stream' };
      expect((await send(path, upload, bytes, 'PUT')).status).toBe(403);
      expect((await send(path, { ...upload, ...csrf }, bytes.subarray(1), 'PUT')).status).toBe(400);
      expect((await send(path, { ...upload, ...csrf }, bytes, 'PUT')).status).toBe(200);
      expect((await send(path, { ...upload, ...csrf }, bytes, 'PUT')).status).toBe(409);
    } finally {
      proxy.kill();
      web.close();
      await gateway.close();
      if (key) await storage().remove(key);
      if (userId) {
        await f.db.passwordCredential.deleteMany({ where: { userId } });
        await f.db.authIdentity.deleteMany({ where: { userId } });
        await f.db.outboxEvent.deleteMany({ where: { aggregateId: userId } });
      }
      await f.close();
      vi.unstubAllEnvs();
    }
  },
  60000,
);
