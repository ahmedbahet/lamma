import { randomUUIDv7 } from 'node:crypto';
import { expect, it } from 'vitest';
import { PasswordService } from '../../apps/api/src/auth/password.service';
import { processPrivacyExport } from '../../apps/worker/src/privacy-export';
import { fixture } from './profile-fixture';

it('requires reauthentication, exports only to the owner and hides a pending-deletion account', async () => {
  const f = await fixture();
  const document = 'test-' + randomUUIDv7().slice(-20);
  let userId: string | undefined;
  try {
    const [owner, viewer] = await Promise.all([f.account(), f.account()]);
    userId = owner.id;
    const password = 'Synthetic ' + randomUUIDv7();
    const hash = await new PasswordService({ contains: async () => false }).hash(password);
    await f.db.passwordCredential.create({ data: { userId: owner.id, hash } });
    const policyPath = 'settings/privacy-rights/policy-acceptances';
    const policy = { document, version: 'fixture-1' };
    expect((await owner.request(policyPath, 'POST', policy)).status).toBe(404);
    await f.db.policyVersion.create({ data: { ...policy, active: true } });
    for (let i = 0; i < 2; i++) expect((await owner.request(policyPath, 'POST', policy)).status).toBe(200);
    expect(await f.db.policyAcceptance.count({ where: { userId, document } })).toBe(1);
    const exportPath = 'settings/privacy-rights/export';
    expect((await owner.request(exportPath, 'POST', { password: 'wrong' })).status).toBe(403);
    const requests = await Promise.all(Array.from({ length: 2 }, () => owner.request(exportPath, 'POST', { password })));
    expect(requests.map((result) => result.status)).toEqual([200, 200]);
    expect(await f.db.dataExportRequest.count({ where: { userId } })).toBe(1);
    expect((await (await owner.request(exportPath)).json()).data.status).toBe('pending');
    expect(await processPrivacyExport(f.db, new Date(), owner.id)).toBe(true);
    const { data: ready } = await (await owner.request(exportPath)).json();
    expect(ready.snapshot.profile.username).toBe(owner.username);
    expect(ready.snapshot.policyAcceptances).toEqual([expect.objectContaining(policy)]);
    expect(JSON.stringify(ready)).not.toContain(hash);
    expect((await (await viewer.request(exportPath)).json()).data).toBeNull();
    expect((await viewer.request('profiles/' + owner.username)).status).toBe(200);
    const search = 'search?category=users&q=' + encodeURIComponent(owner.username);
    const findAccount = async () => {
      const response = await viewer.request(search);
      expect(response.status).toBe(200);
      return (await response.json()).data.users.items;
    };
    expect(await findAccount()).toContainEqual(expect.objectContaining({ id: owner.id }));
    const deletionPath = 'settings/privacy-rights/deletion';
    expect((await owner.request(deletionPath, 'POST', { password, confirmed: false })).status).toBe(400);
    expect((await owner.request(deletionPath, 'POST', { password: 'wrong', confirmed: true })).status).toBe(403);
    expect((await owner.request(deletionPath, 'POST', { password, confirmed: true })).status).toBe(200);
    expect(await f.db.accountDeletionRequest.count({ where: { userId } })).toBe(1);
    expect(await f.db.dataExportRequest.count({ where: { userId } })).toBe(0);
    expect(await f.db.user.findUnique({ where: { id: userId } })).toMatchObject({ state: 'DELETION_PENDING' });
    expect((await viewer.request('profiles/' + owner.username)).status).toBe(404);
    expect(await findAccount()).not.toContainEqual(expect.objectContaining({ id: owner.id }));
    expect((await owner.request(exportPath)).status).toBe(403);
  } finally {
    if (userId) await f.db.passwordCredential.deleteMany({ where: { userId } });
    await f.db.policyAcceptance.deleteMany({ where: { document, ...(userId && { userId }) } });
    await f.db.policyVersion.deleteMany({ where: { document } });
    await f.close();
  }
}, 90000);
