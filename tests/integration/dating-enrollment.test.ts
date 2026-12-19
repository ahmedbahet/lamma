import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';

it('keeps mock assurance, affirmative consent and safety acknowledgement distinct at the HTTP entry point', async () => {
  const f = await fixture();
  try {
    const adult = await f.account();
    const restricted = await f.account();
    await f.db.user.update({
      where: { id: restricted.id },
      data: { state: 'RESTRICTED', restrictedFeatures: ['dating'] },
    });
    const enrollment = 'dating/enrollment';
    const assurance = 'dating/assurance/mock';
    const optIn = { optedIn: true, safetyVersion: 1 };
    const synthetic = { syntheticAccount: true };
    const status = async () => (await (await adult.request(enrollment)).json()).data;

    expect(await status()).toEqual({
      optedIn: false,
      safetyAcknowledged: false,
      assurancePassed: false,
      eligible: false,
    });
    expect((await fetch(f.base + enrollment)).status).toBe(403);
    expect((await adult.request(enrollment, 'PUT', optIn)).status).toBe(403);
    expect((await adult.request(assurance, 'POST', { syntheticAccount: false })).status).toBe(400);
    expect((await restricted.request(assurance, 'POST', synthetic)).status).toBe(403);
    const passes = await Promise.all([
      adult.request(assurance, 'POST', synthetic),
      adult.request(assurance, 'POST', synthetic),
    ]);
    expect(passes.map((result) => result.status)).toEqual([200, 200]);
    expect(await f.db.ageAssuranceRecord.count({ where: { userId: adult.id } })).toBe(1);
    expect(await status()).toMatchObject({ assurancePassed: true, eligible: false });
    expect((await adult.request(enrollment, 'PUT', { optedIn: true })).status).toBe(400);
    expect((await adult.request(enrollment, 'PUT', optIn)).status).toBe(200);
    expect(await status()).toMatchObject({ safetyAcknowledged: true, eligible: true });
    expect((await adult.request(enrollment, 'PUT', { optedIn: false })).status).toBe(200);
    expect(await status()).toMatchObject({
      optedIn: false,
      assurancePassed: true,
      eligible: false,
    });
  } finally {
    await f.close();
  }
}, 20000);
