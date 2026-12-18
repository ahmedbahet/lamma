import type { Transaction } from '@lamma/database';
import type { DatingPreferencesInput, DatingProfileInput } from '@lamma/validation';

export function datingAccount(db: Transaction, id: string) {
  return db.user.findUnique({
    where: { id },
    select: {
      id: true,
      state: true,
      restrictedFeatures: true,
      profile: { select: { birthDate: true } },
      ageAssurance: { select: { provider: true } },
      datingEnrollment: { select: { safetyVersion: true, optedInAt: true } },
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

export function lockDatingAccount(db: Transaction, id: string) {
  return db.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid FOR UPDATE`;
}

export const datingProfileFields = {
  biography: true,
  gender: true,
  region: true,
  showRegion: true,
  language: true,
  interests: true,
  games: true,
  prompts: true,
  photoIds: true,
} as const;

export const datingPreferencesFields = {
  minAge: true,
  maxAge: true,
  genders: true,
  regions: true,
  discoverable: true,
} as const;

export function readDatingProfile(db: Transaction, userId: string) {
  return db.datingProfile.findUnique({ where: { userId }, select: datingProfileFields });
}

export function readDatingPreferences(db: Transaction, userId: string) {
  return db.datingPreference.findUnique({ where: { userId }, select: datingPreferencesFields });
}

export async function eligiblePhotoIds(db: Transaction, ownerId: string, selected: string[]) {
  if (!selected.length) return [];
  const photos = await db.userPhoto.findMany({
    where: {
      ownerId,
      assetId: { in: selected },
      asset: { state: 'READY', video: false, voice: false, chatOnly: false, storyOnly: false },
    },
    select: { assetId: true },
  });
  const eligible = new Set(photos.map(({ assetId }) => assetId));
  return selected.filter((id) => eligible.has(id));
}

export function saveDatingProfile(db: Transaction, userId: string, input: DatingProfileInput) {
  return db.datingProfile.upsert({
    where: { userId },
    update: input,
    create: { userId, ...input },
    select: datingProfileFields,
  });
}

export function saveDatingPreferences(
  db: Transaction,
  userId: string,
  input: DatingPreferencesInput,
) {
  return db.datingPreference.upsert({
    where: { userId },
    update: input,
    create: { userId, ...input },
    select: datingPreferencesFields,
  });
}
