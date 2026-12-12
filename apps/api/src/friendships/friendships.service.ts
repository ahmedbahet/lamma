import { Inject, Injectable } from '@nestjs/common';
import type { FriendRequestCreate } from '@lamma/validation';
import { SessionService } from '../auth/session.service';
import * as repo from './friendships.repository';
@Injectable()
export class FriendshipsService {
  constructor(@Inject(SessionService) private readonly sessions: SessionService) {}
  create(id: string, input: FriendRequestCreate) {
    return this.sessions.repo.db.$transaction((tx) => repo.createRequest(tx, id, input));
  }
  respond(id: string, requestId: string, action: 'accept' | 'decline' | 'cancel') {
    return this.sessions.repo.db.$transaction((tx) =>
      repo.respondRequest(tx, id, requestId, action),
    );
  }
  requests(id: string) {
    return this.sessions.repo.db.$transaction((tx) => repo.requests(tx, id));
  }
  friends(id: string) {
    return this.sessions.repo.db.$transaction((tx) => repo.friends(tx, id));
  }
  unfriend(id: string, targetId: string) {
    return this.sessions.repo.db.$transaction((tx) => repo.unfriend(tx, id, targetId));
  }
  block(id: string, targetId: string) {
    return this.sessions.repo.db.$transaction((tx) => repo.block(tx, id, targetId));
  }
}
