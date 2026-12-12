import { Inject, Injectable } from '@nestjs/common';
import type { FriendRequestCreate } from '@lamma/validation';
import { SessionService } from '../auth/session.service';
import * as repo from './friendships.repository';
import type { Transaction } from '@lamma/database';
import { actor, readProfile } from '../profiles/profiles.repository';
import { access } from '../profiles/profiles.policy';
async function peer(tx: Transaction, viewer: string, target: string) {
  const profile = await tx.userProfile.findUnique({
    where: { userId: target },
    select: { username: true },
  });
  if (!profile) return undefined;
  const [a, p] = await Promise.all([actor(tx, viewer), readProfile(tx, viewer, profile.username)]);
  const ids = repo.pair(viewer, target);
  const friends = !!(await tx.friendship.findUnique({ where: { lowId_highId: ids } }));
  return p && access(a, p, undefined, friends)
    ? { username: p.username, displayName: p.displayName }
    : undefined;
}
@Injectable()
export class FriendshipsService {
  constructor(@Inject(SessionService) private readonly sessions: SessionService) {}
  async create(id: string, input: FriendRequestCreate) {
    const r = await this.sessions.repo.db.$transaction((tx) => repo.createRequest(tx, id, input));
    return { ...r, incoming: r.recipientId === id };
  }
  async respond(id: string, requestId: string, action: 'accept' | 'decline' | 'cancel') {
    const r = await this.sessions.repo.db.$transaction((tx) =>
      repo.respondRequest(tx, id, requestId, action),
    );
    return { ...r, incoming: r.recipientId === id };
  }
  async requests(id: string) {
    return this.sessions.repo.db.$transaction(async (tx) => {
      const rows = await repo.requests(tx, id);
      const enriched = await Promise.all(
        rows.map(async (r) => ({
          ...r,
          incoming: r.recipientId === id,
          peer: await peer(tx, id, r.recipientId === id ? r.senderId : r.recipientId),
        })),
      );
      return enriched.filter((r) => !!r.peer);
    });
  }
  friends(id: string) {
    return this.sessions.repo.db.$transaction(async (tx) => {
      const enriched = await Promise.all(
        (await repo.friends(tx, id)).map(async (r) => ({
          ...r,
          peer: await peer(tx, id, r.userId),
        })),
      );
      return enriched.filter((r) => !!r.peer);
    });
  }
  unfriend(id: string, targetId: string) {
    return this.sessions.repo.db.$transaction((tx) => repo.unfriend(tx, id, targetId));
  }
  block(id: string, targetId: string) {
    return this.sessions.repo.db.$transaction((tx) => repo.block(tx, id, targetId));
  }
  unblock(id: string, targetId: string) {
    return this.sessions.repo.db.$transaction((tx) => repo.unblock(tx, id, targetId));
  }
  async blocks(id: string) {
    const rows = await this.sessions.repo.db.userBlock.findMany({
      where: { ownerId: id },
      select: { targetId: true },
      take: 50,
    });
    return rows.map((r) => ({ userId: r.targetId }));
  }
}
