import { it, expect } from 'vitest';
import { randomBytes, randomUUIDv7 } from 'node:crypto';
import { fixture } from './profile-fixture';
import { fingerprint, origin } from '../../apps/api/src/admin/auth.repository';
import { staffRoles, staffScope, staffSections } from '../../packages/permissions/src';
it('limits staff HTTP access, audits successful reads and revokes access immediately', async () => {
  const f = await fixture();
  let token = randomBytes(32).toString('base64url');
  let hash = fingerprint(token);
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
  const assigned = await f.db.user.create({ data: { state: 'ACTIVE' } });
  const unassigned = await f.db.user.create({ data: { state: 'ACTIVE' } });
  const privateMarker = randomUUIDv7();
  const ticket = await f.db.supportTicket.create({
    data: {
      ownerId: assigned.id,
      category: 'ACCOUNT',
      subject: privateMarker,
      requestId: randomUUIDv7(),
    },
  });
  await f.db
    .$executeRaw`INSERT INTO staff_assignments (staff_id,section,resource_id) VALUES (${id}::uuid,'users',${assigned.id}::uuid),(${id}::uuid,'support',${ticket.id}::uuid)`;
  const commandId = randomUUIDv7();
  const commands = [
    { op: 'end', id: commandId },
    { op: 'approve', id: commandId },
    { op: 'refund', id: commandId },
    { op: 'flag', key: 'synthetic_staff_test', active: false },
    { op: 'feature', id: commandId, active: false },
    { op: 'import', input: { locale: 'en', data: 'invalid' } },
    {
      op: 'translate',
      id: commandId,
      locale: 'en',
      content: {
        prompt: 'test',
        a: '1',
        b: '2',
        c: '3',
        d: '4',
        correct: 'a',
        category: 'test',
        difficulty: 'test',
        source: 'test',
      },
    },
    { op: 'reconcile' },
  ];
  const permitted: Record<string, string[]> = {
    admin: ['end', 'approve', 'feature', 'import', 'translate'],
    moderator: ['end'],
    games: ['approve', 'import', 'translate'],
    finance: ['refund', 'reconcile'],
  };

  try {
    expect((await post('session', {}, 'lamma=' + token)).status).toBe(403);
    expect((await post('session', {}, undefined, 'https://invalid.example')).status).toBe(403);
    expect((await post('session', { role: 'owner' })).status).toBe(400);
    for (const role of staffRoles) {
      token = randomBytes(32).toString('base64url');
      hash = fingerprint(token);
      await f.db.staffAccount.update({
        where: { id },
        data: { role, sessions: { create: { hash, expiresAt: new Date(Date.now() + 600000) } } },
      });
      for (const section of staffSections) {
        const response = await post('section', { section });
        expect(response.status, role + ' ' + section).toBe(staffScope(role, section) ? 200 : 403);
        expect(await response.text()).not.toMatch(
          /ciphertext|privateName|messageBody|publicKey|credentialId/,
        );
      }
      if (role !== 'owner') {
        for (const input of commands) {
          if (!permitted[role]?.includes(input.op))
            expect((await post('command', input)).status, role + ' ' + input.op).toBe(403);
        }
      }
      if (role === 'support' || role === 'moderator') {
        const read = async (target: string) =>
          (await (await post('section', { section: 'users', id: target })).json()).data;
        expect(await read(assigned.id)).toEqual([expect.objectContaining({ id: assigned.id })]);
        expect(await read(unassigned.id)).toEqual([]);
      }
      if (role === 'support') {
        const result = await post('section', { section: 'support', id: ticket.id });
        expect((await result.json()).data).toEqual([
          { id: ticket.id, key: 'support', value: 'OPEN', detail: 'ACCOUNT' },
        ]);
      }
      for (const proposal of [
        { op: 'export' },
        { op: 'role', target: commandId, role: 'analyst' },
        { op: 'adjust', target: assigned.id, amount: 5000 },
      ]) {
        const key = randomUUIDv7();

        const outcome = await post('approval', { id: key, proposal });
        const allowed = role === 'owner' || (role === 'finance' && proposal.op === 'adjust');
        expect(outcome.status, role + ' ' + proposal.op).toBe(allowed ? 200 : 403);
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
    await f.db.$executeRaw`DELETE FROM staff_approvals WHERE requester=${id}::uuid`;
    await f.db.staffAccount.delete({ where: { id } });
    await f.db.supportTicket.delete({ where: { id: ticket.id } });
    await f.db.user.deleteMany({ where: { id: { in: [assigned.id, unassigned.id] } } });
    await f.close();
  }
}, 180000);
