import { it, expect } from 'vitest';
import { randomBytes } from 'node:crypto';
import { fixture } from './profile-fixture';
import { fingerprint, origin } from '../../apps/api/src/admin/auth.repository';
import { staffRoles, staffScope, staffSections } from '../../packages/permissions/src';
it('limits staff HTTP access, audits successful reads and revokes access immediately', async () => {
  const f = await fixture();
  const token = randomBytes(32).toString('base64url');
  const hash = fingerprint(token);
  const { id } = await f.db.staffAccount.create({
    data: {
      credentialId: hash,
      publicKey: randomBytes(32),
      enabled: true,
      role: 'analyst',
      sessions: { create: { hash, expiresAt: new Date(Date.now() + 600000) } },
    },
  });
  const post = (
    path: string,
    body: unknown = {},
    cookie = 'lamma_staff=' + token,
    site = origin(),
  ) =>
    fetch(f.base + 'admin/' + path, {
      method: 'POST',
      headers: { cookie, origin: site, 'x-staff-request': '1', 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  try {
    expect((await post('session', {}, 'lamma=' + token)).status).toBe(403);
    expect((await post('session', {}, undefined, 'https://invalid.example')).status).toBe(403);
    expect((await post('session', { role: 'owner' })).status).toBe(400);
    for (const role of staffRoles) {
      await f.db.staffAccount.update({ where: { id }, data: { role } });
      for (const section of staffSections) {
        const response = await post('section', { section });
        expect(response.status, role + ' ' + section).toBe(staffScope(role, section) ? 200 : 403);
        expect(await response.text()).not.toMatch(
          /ciphertext|privateName|messageBody|publicKey|credentialId/,
        );
      }
      const result = await post('session');
      expect(result.status).toBe(200);
      expect((await result.json()).data.sections).toEqual(
        staffSections.filter((section) => staffScope(role, section)),
      );
    }
    expect(
      await f.db.auditLog.count({ where: { actorId: id, action: 'staff.session.read' } }),
    ).toBe(staffRoles.length);
    await f.db.staffAccount.update({ where: { id }, data: { enabled: false } });
    expect((await post('session')).status).toBe(403);
    await f.db.staffAccount.update({ where: { id }, data: { enabled: true } });
    await f.db.staffSession.update({ where: { hash }, data: { expiresAt: new Date(0) } });
    expect((await post('session')).status).toBe(403);
  } finally {
    await f.db.staffAccount.delete({ where: { id } });
    await f.close();
  }
}, 180000);
