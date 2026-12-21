import { phoneIndex, openPhone } from '../../apps/api/src/auth/phone';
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
    const before = a.headers();
    const csrfDenied = await fetch(base + 'logout', {
      method: 'POST',
      headers: { ...before, origin: 'https://invalid.example', 'content-type': 'application/json' },
      body: '{}',
    });
    expect(csrfDenied.status).toBe(403);
    const { id, code } = await a.request('verification/start', { phone, purpose: 'register' });
    ids.push(id);
    const challenge = await db.verificationChallenge.findUniqueOrThrow({where:{id}});
    expect(challenge.target).toBe(phoneIndex(phone));
    expect(openPhone(challenge.target, challenge.phoneCipher, challenge.sessionId+':register')).toBe(phone);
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
    const stored = await db.authIdentity.findFirstOrThrow({where:{kind:'phone',value:phoneIndex(phone)}});
    expect(openPhone(stored.value,stored.phoneCipher)).toBe(phone);
    expect((await a.request('bootstrap')).authenticated).toBe(true);
    expect((await fetch(base + 'sessions', { headers: before })).status).toBe(403);
    const foreign = await db.session.create({
      data: {
        tokenHash: randomBytes(32).toString('hex'),
        deviceHash: suffix,
        expiresAt: new Date(Date.now() + 60000),
      },
    });
    await a.request('sessions/revoke', { id: foreign.id }, 403);
    await db.session.delete({ where: { id: foreign.id } });
    expect(await b.request('login', { phone, password: 'wrong' }, 400)).toEqual(
      await b.request('login', { phone: '+201000000001', password: 'wrong' }, 400),
    );
    await b.request('login', { phone, password });
    await b.request('bootstrap');
    const renames = await Promise.allSettled(
      ['a', 'b'].map((prefix) => b.request('username', { username: prefix + suffix, password })),
    );
    expect(renames.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await b.request('username', { username: 'z' + suffix, password }, 400)).code).toBe(
      'USERNAME_UNAVAILABLE',
    );
    const devices = await b.request('sessions');
    expect(devices.items).toHaveLength(2);
    const actor = await db.authIdentity.findFirstOrThrow({ where: { value: phoneIndex(phone) } });
    const alerts = await db.outboxEvent.findMany({ where: { aggregateId: actor.userId } });
    expect(alerts).toHaveLength(2);
    expect(
      alerts.every(
        (row) => row.eventType === 'auth.login.new' && JSON.stringify(row.payload) === '{}',
      ),
    ).toBe(true);
    await b.request('sessions/revoke', {
      id: devices.items.find((row: { current: boolean }) => !row.current).id,
    });
    await a.request('sessions', undefined, 403);
    await a.request('bootstrap');
    await a.request('login', { phone, password });
    await b.request('logout', { all: true });
    await a.request('sessions', undefined, 403);
    expect((await b.request('bootstrap')).authenticated).toBe(false);
  } finally {
    await app.close();
    const identity = await db.authIdentity.findFirst({ where: { value: phoneIndex(phone) } });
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
