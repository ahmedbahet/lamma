import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { it, expect } from 'vitest';
import { AuthRepository } from '../../apps/api/src/auth/auth.repository';
import { PasskeyService } from '../../apps/api/src/auth/passkey.service';
import { PasswordService } from '../../apps/api/src/auth/password.service';
if (existsSync('.env')) process.loadEnvFile('.env');
it('rejects anonymous enrollment and serializes redemption of a verified assertion', async () => {
  const repo = new AuthRepository(),
    db = repo.db;
  const service = new PasskeyService(repo, 'http://localhost:3000');
  const { session } = await repo.create(db, randomBytes(32).toString('hex'));
  const user = await db.user.create({ data: { state: 'ACTIVE' } });
  try {
    await expect(
      service.options(session, { mode: 'register' }, new PasswordService()),
    ).rejects.toThrow('DENIED');
    const options = await service.options(session, { mode: 'login' }, new PasswordService());
    const issued = await db.session.findUniqueOrThrow({ where: { id: session.id } });
    expect(issued.webauthnHash).toBeTruthy();
    expect(issued.webauthnHash).not.toEqual(options.challenge);
    const key = await db.passkey.create({
      data: {
        userId: user.id,
        credentialId: randomBytes(32).toString('hex'),
        publicKey: randomBytes(32),
        transports: [],
      },
    });
    const attempt = () => service.repo.signIn(issued, key, 1);
    const result = await Promise.allSettled([attempt(), attempt()]);
    expect(result.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await db.session.count({ where: { userId: user.id } })).toBe(1);
  } finally {
    await db.passkey.deleteMany({ where: { userId: user.id } });
    await db.outboxEvent.deleteMany({ where: { aggregateId: user.id } });
    await db.securityEvent.deleteMany({ where: { userId: user.id } });
    await db.session.deleteMany({ where: { OR: [{ userId: user.id }, { id: session.id }] } });
    await db.user.delete({ where: { id: user.id } });
    await db.$disconnect();
  }
}, 30000);
