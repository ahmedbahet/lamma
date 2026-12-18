import type { Transaction } from '@lamma/database';

export function datingAccount(db: Transaction, id: string) {
  return db.user.findUnique({
    where: { id },
    select: {
      id: true,
      state: true,
      restrictedFeatures: true,
      profile: { select: { birthDate: true } },
      ageAssurance: { select: { provider: true } },
      datingEnrollment: { select: { safetyVersion: true } },
    },
  });
}

export function recordAssurance(db: Transaction, userId: string, provider: string, passedAt: Date) {
  return db.ageAssuranceRecord.upsert({
    where: { userId },
    create: { userId, provider, passedAt },
    update: { provider, passedAt },
  });
}

export function setEnrollment(db: Transaction, userId: string, now: Date, safetyVersion?: number) {
  if (safetyVersion === undefined) return db.datingEnrollment.deleteMany({ where: { userId } });
  return db.datingEnrollment.upsert({
    where: { userId },
    create: { userId, optedInAt: now, safetyVersion },
    update: { safetyVersion },
  });
}
