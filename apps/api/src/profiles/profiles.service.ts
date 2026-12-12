import { allows } from '@lamma/permissions';
import { profileView, type ProfilePatch } from '@lamma/validation';
import type { Transaction } from '@lamma/database';
import { actor, readProfile, updateProfile } from './profiles.repository';
import { access } from './profiles.policy';
export function age(birth: Date, now = new Date()) {
  return (
    now.getUTCFullYear() -
    birth.getUTCFullYear() -
    Number(now.toISOString().slice(5, 10) < birth.toISOString().slice(5, 10))
  );
}
export async function profile(
  db: Transaction,
  id: string,
  username?: string,
  patch?: ProfilePatch,
) {
  const a = await actor(db, id);
  if (patch) {
    if (
      !allows(a, 'profile', { ownerId: id, blocked: false }) ||
      !allows(a, 'edit', { ownerId: id, blocked: false })
    )
      throw Error('DENIED');
    await updateProfile(db, id, patch);
  }
  const p = await readProfile(db, id, username);
  if (!p) throw Error('NOT_FOUND');
  const [lowId, highId] = id < p.userId ? [id, p.userId] : [p.userId, id];
  const friends = !!(
    lowId &&
    highId &&
    (await db.friendship.findUnique({ where: { lowId_highId: { lowId, highId } } }))
  );
  if (!access(a, p, undefined, friends)) throw Error('NOT_FOUND');
  const self = p.userId === id;
  const { bio, city, gender, interests, title } = p;
  const values = {
    bio,
    city,
    gender,
    interests,
    title,
    age: age(p.birthDate),
    joined: p.user.createdAt.toISOString(),
    lastSeen: p.lastSeen?.toISOString(),
    friends: p.statistics?.friends ?? 0,
    games: p.statistics?.games ?? 0,
    wins: p.statistics?.wins ?? 0,
    xp: p.statistics?.xp ?? 0,
    level: p.statistics?.level ?? 1,
  };
  const visible = Object.fromEntries(
    Object.entries(values).filter(([key]) => access(a, p, key as keyof typeof values, friends)),
  );
  return profileView.parse({
    self,
    username: p.username,
    displayName: p.displayName,
    ...visible,
    ...(self
      ? {
          privateName: p.privateName,
          verified: p.user.identities.map((i) => i.kind),
          fields: p.privacy?.fields ?? {},
          audience: p.privacy?.audience ?? 'PUBLIC',
          theme: p.preferences?.theme ?? 'system',
        }
      : {}),
  });
}
