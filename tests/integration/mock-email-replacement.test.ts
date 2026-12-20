import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { PasswordService } from '../../apps/api/src/auth/password.service';
import { fixture } from './profile-fixture';

it('replaces a development email only after password and matching session proof', async () => {
  const f = await fixture();
  const ids: string[] = [];
  try {
    const [owner, other] = await Promise.all([f.account(), f.account()]);
    ids.push(owner.id, other.id);
    const password = 'Synthetic ' + randomUUIDv7();
    const hash = await new PasswordService({ contains: async () => false }).hash(password);
    await f.db.passwordCredential.createMany({ data: ids.map((userId) => ({ userId, hash })) });
    const existing = owner.username + '@example.invalid';
    const replacement = 'new.' + owner.username + '@example.invalid';
    const lookup = { userId_kind: { userId: owner.id, kind: 'email' as const } };
    await f.db.authIdentity.create({ data: { userId: owner.id, kind: 'email', value: existing } });
    const started = await owner.request('auth/email/change/start', 'POST', { email: replacement.toUpperCase() });
    expect(started.status).toBe(200);
    const { data: { id, mockCode: code } } = await started.json();
    expect(await f.db.authIdentity.findUnique({ where: lookup })).toMatchObject({ value: existing });
    const finish = 'auth/email/change/complete';
    expect((await other.request(finish, 'POST', { id, code, password })).status).toBe(400);
    expect((await owner.request(finish, 'POST', { id, code, password: 'wrong' })).status).toBe(400);
    expect((await owner.request('auth/email/complete', 'POST', { code })).status).toBe(400);
    expect(await f.db.authIdentity.findUnique({ where: lookup })).toMatchObject({ value: existing, verifiedAt: null });
    const changed = await owner.request(finish, 'POST', { id, code, password });
    expect(changed.status).toBe(200);
    expect(changed.headers.has('set-cookie')).toBe(true);
    expect(await f.db.authIdentity.findUnique({ where: lookup })).toMatchObject({
      value: replacement, verifiedAt: expect.any(Date),
    });
    expect((await owner.request(finish, 'POST', { id, code, password })).status).toBe(403);
    expect(await f.db.session.count({ where: { userId: owner.id, revokedAt: null } })).toBe(1);
  } finally {
    if (ids.length) {
      const userId = { in: ids };
      await f.db.verificationChallenge.deleteMany({ where: { session: { userId } } });
      await f.db.passwordCredential.deleteMany({ where: { userId } });
      await f.db.authIdentity.deleteMany({ where: { userId } });
    }
    await f.close();
  }
}, 90000);
