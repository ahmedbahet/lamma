import { Inject, Injectable } from '@nestjs/common';
import type { FriendRequestCreate } from '@lamma/validation';
import { SessionService } from '../auth/session.service';
import * as repo from './friendships.repository';
import type { Transaction } from '@lamma/database';
import { actor, readProfile } from '../profiles/profiles.repository';
import { access } from '../profiles/profiles.policy';
import { visiblePage, type PageQuery } from '../social-pagination';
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
  async requests(id: string, query: PageQuery) {
    return this.sessions.repo.db.$transaction(async (tx) => {
      return visiblePage(
        query,
        (cursor) => repo.requests(tx, id, cursor),
        (r) => r.id,
        async (r) => {
          const person = await peer(tx, id, r.recipientId === id ? r.senderId : r.recipientId);
          return person ? { ...r, incoming: r.recipientId === id, peer: person } : undefined;
        },
      );
    });
  }
  friends(id: string, query: PageQuery) {
    return this.sessions.repo.db.$transaction(async (tx) => {
      return visiblePage(
        query,
        (cursor) => repo.friends(tx, id, cursor),
        (r) => r.userId,
        async (r) => {
          const person = await peer(tx, id, r.userId);
          return person ? { ...r, peer: person } : undefined;
        },
      );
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
  async blocks(id: string, query: PageQuery) {
    return visiblePage(
      query,
      (cursor) =>
        this.sessions.repo.db.userBlock.findMany({
          where: { ownerId: id, ...(cursor ? { targetId: { gt: cursor } } : {}) },
          select: { targetId: true },
          orderBy: { targetId: 'asc' },
          take: 50,
        }),
      (r) => r.targetId,
      async (r) => ({ userId: r.targetId }),
    );
  }
}
