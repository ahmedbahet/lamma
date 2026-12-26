import { it, expect } from 'vitest';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { database } from '../../packages/database/src';
import { RiskRepository } from '../../apps/api/src/auth/risk.repository';
import { RiskService } from '../../apps/api/src/auth/risk.service';
if (existsSync('.env')) process.loadEnvFile('.env');
it('serializes admission across sessions and devices and separates poll windows', async () => {
  const db = database(),
    risk = new RiskService(new RiskRepository(db));
  const entropy = () => randomBytes(20).toString('hex');
  const create = () =>
    db.session.create({
      data: {
        tokenHash: entropy(),
        deviceHash: entropy(),
        expiresAt: new Date(Date.now() + 120000),
      },
    });
  const a = await create(),
    b = await create(),
    phone = '+2010' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
  try {
    for (const [key, limit] of [
      ['verification/start', 3],
      ['login', 5],
    ] as const) {
      const results = await Promise.allSettled(
        Array.from({ length: limit + 2 }, (_, i) => risk.reserve(key, i % 2 ? a : b, phone)),
      );
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(limit);
      for (const r of results)
        if (r.status === 'rejected') expect(r.reason.message).toBe('RATE_LIMITED');
    }
    await expect(risk.reserve('recovery/start', a, phone)).rejects.toThrow('RATE_LIMITED');
    await risk.reserve('verification/status', a);
    await expect(risk.reserve('verification/status', a)).rejects.toThrow('RATE_LIMITED');
    await risk.reserve('verification/status', b);
    const reservations = new RiskRepository(db);
    const results = await Promise.allSettled(Array.from({ length: 4 }, () =>
      reservations.reserve(a, {
        action: 'device_test', subjectHash: entropy(), deviceLimit: 2, limit: 1, windowMs: 60000,
      }),
    ));
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(2);
    for (const result of results)
      if (result.status === 'rejected') expect(result.reason.message).toBe('RATE_LIMITED');
    expect(await db.securityEvent.count({
      where: { action: 'device_test', deviceHash: a.deviceHash },
    })).toBe(2);
    expect(await db.securityEvent.count({ where: { subjectHash: phone } })).toBe(0);
  } finally {
    await db.securityEvent.deleteMany({
      where: { deviceHash: { in: [a.deviceHash, b.deviceHash] } },
    });
    await db.session.deleteMany({ where: { id: { in: [a.id, b.id] } } });
    await db.$disconnect();
  }
}, 30000);
