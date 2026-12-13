import { feedWeights } from '@lamma/config';
import type { Transaction } from '@lamma/database';
import { allows } from '@lamma/permissions';
import type { FeedMode } from '@lamma/validation';
import { actor } from '../profiles/profiles.repository';

export async function feedMode(db: Transaction, userId: string) {
  return (await db.feedPreference.findUnique({ where: { userId } }))?.mode ?? 'personalized';
}

export async function feedSettings(db: Transaction, userId: string, mode?: FeedMode) {
  if (!allows(await actor(db, userId), 'edit', { ownerId: userId, blocked: false }))
    throw Error('DENIED');
  if (mode)
    await db.feedPreference.upsert({
      where: { userId },
      create: { userId, mode },
      update: { mode },
    });
  return { mode: mode ?? (await feedMode(db, userId)), weights: feedWeights };
}

export function feedSnapshot(snapshotAt?: string, now = new Date()) {
  if (!snapshotAt) return now;
  const date = new Date(snapshotAt);
  const age = now.getTime() - date.getTime();
  if (!Number.isFinite(age) || age < 0 || age > 30 * 60 * 1000) throw Error('INVALID_INPUT');
  return date;
}
