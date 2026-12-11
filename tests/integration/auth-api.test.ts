import { it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createApi } from '../../apps/api/src/main';
import { database } from '../../packages/database/src';
if (existsSync('.env')) process.loadEnvFile('.env');
it('exercises registration, live verification, password login and session revocation via HTTP', async () => {
  const app = await createApi();
  await app.listen(0, '127.0.0.1');
  const base = (await app.getUrl()) + '/api/v1/auth/';
  const db = database();
  const suffix = randomBytes(5).toString('hex');
  const phone = '+2010' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
  const password = randomBytes(20).toString('base64url');
  const browser = () => {
    let cookie = '',
      csrf = '';
    async function request(path: string, body?: object, expected = 200) {
      const r = await fetch(base + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          cookie,
          'x-csrf-token': csrf,
          origin: 'http://127.0.0.1:3000',
          'content-type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const result = await r.json();
      expect(r.status, path + ' ' + (result.error?.code ?? '')).toBe(expected);
      cookie = r.headers.get('set-cookie')?.split(';')[0] ?? cookie;
      if (path === 'bootstrap') csrf = result.data.csrf;
      return result.data ?? result.error;
    }
    return { request, headers: () => ({ cookie }) };
  };
  const a = browser(),
    b = browser();
  const ids: string[] = [];
  try {
    await a.request('bootstrap');
    await b.request('bootstrap');
    const { id, code } = await a.request('verification/start', { phone, purpose: 'register' });
    ids.push(id);
    const query = '?id=' + id + '&purpose=register';
    expect((await b.request('verification/status' + query)).status).toBe('expired');
    const stream = fetch(base + 'verification/events' + query, {
      headers: a.headers(),
      signal: AbortSignal.timeout(10000),
    }).then((r) => r.text());
    await a.request('verification/mock', { id, code, purpose: 'register' });
    expect(await stream).toContain('auth.verification.updated');
    expect((await a.request('verification/complete', { id, purpose: 'register' })).next).toBe(
      'register',
    );
    await a.request('register', {
      id,
      privateName: 'Private',
      displayName: 'Tester',
      username: 'u' + suffix,
      birthDate: '2000-01-01',
      email: suffix + '@example.test',
      password,
      confirmPassword: password,
      terms: true,
      privacy: true,
      marketing: false,
    });
    expect((await a.request('bootstrap')).authenticated).toBe(true);
    expect(await b.request('login', { phone, password: 'wrong' }, 400)).toEqual(
      await b.request('login', { phone: '+201000000001', password: 'wrong' }, 400),
    );
    await b.request('login', { phone, password });
    await b.request('bootstrap');
    const devices = await b.request('sessions');
    expect(devices.items).toHaveLength(2);
    await b.request('sessions/revoke', {
      id: devices.items.find((row: { current: boolean }) => !row.current).id,
    });
    await a.request('sessions', undefined, 403);
    await b.request('logout', {});
    expect((await b.request('bootstrap')).authenticated).toBe(false);
  } finally {
    await app.close();
    const identity = await db.authIdentity.findFirst({ where: { value: phone } });
    if (identity) {
      const where = { userId: identity.userId };
      await db.verificationChallenge.deleteMany({ where: { session: where } });
      await db.session.deleteMany({ where });
      await db.consentRecord.deleteMany({ where });
      await db.passwordCredential.deleteMany({ where });
      await db.authIdentity.deleteMany({ where });
      await db.userProfile.deleteMany({ where });
      await db.securityEvent.deleteMany({ where });
      await db.outboxEvent.deleteMany({ where: { aggregateId: identity.userId } });
      await db.user.delete({ where: { id: identity.userId } });
    }
    await db.verificationChallenge.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
}, 30000);
