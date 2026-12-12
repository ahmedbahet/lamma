import type { Transaction } from '@lamma/database';
import { usernameKey, type ProfilePatch } from '@lamma/validation';
export function readProfile(db: Transaction, id: string, username?: string) {
  return db.userProfile.findUnique({
    where: username === undefined ? { userId: id } : { normalizedUsername: usernameKey(username) },
    include: {
      preferences: true,
      privacy: true,
      statistics: true,
      user: {
        select: {
          state: true,
          createdAt: true,
          identities: { where: { verifiedAt: { not: null } }, select: { kind: true } },
          outgoingBlocks: { where: { targetId: id } },
          incomingBlocks: { where: { ownerId: id } },
        },
      },
    },
  });
}
export function actor(db: Transaction, id: string) {
  return db.user.findUniqueOrThrow({
    where: { id },
    select: { id: true, state: true, restrictedFeatures: true },
  });
}
export async function areFriends(db: Transaction, a: string, b: string) {
  if (a === b) return false;
  const ids = a < b ? { lowId: a, highId: b } : { lowId: b, highId: a };
  return !!(await db.friendship.findUnique({ where: { lowId_highId: ids } }));
}
export function updateProfile(db: Transaction, userId: string, patch: ProfilePatch) {
  const { theme, audience, fields, ...data } = patch;
  const privacy = { audience, fields };
  return db.userProfile.update({
    where: { userId },
    data: {
      ...data,
      ...(theme ? { preferences: { upsert: { create: { theme }, update: { theme } } } } : {}),
      ...(audience || fields ? { privacy: { upsert: { create: privacy, update: privacy } } } : {}),
    },
  });
}
export type Profile = NonNullable<Awaited<ReturnType<typeof readProfile>>>;
