import { expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { database } from '../../packages/database/src';
import { ChallengeRepository } from '../../apps/api/src/auth/challenge.repository';
import { ChallengeService } from '../../apps/api/src/auth/challenge.service';
if (existsSync('.env')) process.loadEnvFile('.env');

it('binds one live challenge to browser, sender and purpose, consuming once under contention', async () => {
  const db = database();
  const repo = new ChallengeRepository(db),
    service = new ChallengeService(repo);
  const session = () =>
    db.session.create({
      data: {
        tokenHash: randomUUID(),
        deviceHash: randomUUID(),
        expiresAt: new Date(Date.now() + 600000),
      },
    });
  const [a, b] = await Promise.all([session(), session()]);
  const phone = '+201000000000';
  const prefix = randomUUID();
  try {
    const old = await service.start(a.id, 'login', phone);
    const current = await service.start(a.id, 'login', phone);
    expect(current.code).toMatch(/^LM-[\w-]{22}$/);
    expect(await repo.status(a.id, old.id, 'login')).toBeNull();
    expect(await repo.status(b.id, current.id, 'login')).toBeNull();
    expect(
      (await db.verificationChallenge.findUniqueOrThrow({ where: { id: current.id } })).codeHash,
    ).not.toContain(current.code);
    const input = {
      provider: 'mock',
      purpose: 'login',
      messageId: prefix,
      sender: phone,
      code: current.code,
    } as const;
    expect(await service.accept({ ...input, messageId: prefix + '1', code: old.code })).toBe(false);
    expect(
      await service.accept({ ...input, messageId: prefix + '2', sender: '+201111111111' }),
    ).toBe(false);
    expect(await service.accept({ ...input, messageId: prefix + '3', purpose: 'register' })).toBe(
      false,
    );
    const claim = (who = a.id, purpose: 'login' | 'register' = 'login') =>
      db.$transaction((tx) => repo.consume(tx, who, current.id, purpose));
    await expect(claim()).rejects.toThrow('VERIFICATION_FAILED');
    expect((await Promise.all([service.accept(input), service.accept(input)])).sort()).toEqual([
      false,
      true,
    ]);
    await expect(claim(b.id)).rejects.toThrow('VERIFICATION_FAILED');
    await expect(claim(a.id, 'register')).rejects.toThrow('VERIFICATION_FAILED');
    expect(
      (await Promise.allSettled([claim(), claim()])).filter((r) => r.status === 'fulfilled'),
    ).toHaveLength(1);
    await expect(claim()).rejects.toThrow('VERIFICATION_FAILED');
    const expired = await service.start(a.id, 'recovery', phone);
    await db.verificationChallenge.update({
      where: { id: expired.id },
      data: { createdAt: new Date(Date.now() - 301000), expiresAt: new Date(Date.now() - 1000) },
    });
    expect(
      await service.accept({
        ...input,
        messageId: prefix + '4',
        purpose: 'recovery',
        code: expired.code,
      }),
    ).toBe(false);
    expect(await repo.status(a.id, expired.id, 'recovery')).toBeNull();
  } finally {
    await db.webhookReceipt.deleteMany({ where: { messageId: { startsWith: prefix } } });
    await db.verificationChallenge.deleteMany({ where: { sessionId: a.id } });
    await db.session.deleteMany({ where: { id: { in: [a.id, b.id] } } });
    await db.$disconnect();
  }
}, 15000);
