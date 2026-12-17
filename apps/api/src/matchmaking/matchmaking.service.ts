import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import type { MatchmakingCreate, MatchmakingTicket } from '@lamma/validation';
import { SessionService } from '../auth/session.service';
import {
  cancelTicket,
  joinQueue,
  queueKey,
  pollTicket,
  waitingQueue,
} from './matchmaking.repository';

@Injectable()
export class MatchmakingService implements OnModuleDestroy {
  private readonly cache = process.env.REDIS_URL
    ? new Redis(process.env.REDIS_URL, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        commandTimeout: 700,
      })
    : undefined;

  constructor(@Inject(SessionService) readonly sessions: SessionService) {
    this.cache?.on('error', () => {
      /* PostgreSQL can serve the queue while Redis reconnects. */
    });
  }

  onModuleDestroy() {
    this.cache?.disconnect();
  }

  private async refresh(ticket: MatchmakingTicket, now: Date) {
    if (!this.cache) return;
    const queue = await waitingQueue(this.sessions.repo.db, ticket, now);
    const key = queueKey(ticket);
    const update = this.cache.multi().del(key);
    if (queue.length)
      update
        .zadd(key, ...queue.flatMap(({ id, createdAt }) => [createdAt.getTime(), id]))
        .expire(key, 60);
    await update.exec().catch(() => undefined);
  }

  async create(userId: string, input: MatchmakingCreate) {
    const now = new Date();
    const hints = await this.cache?.zrange(queueKey(input), 0, 59).catch(() => []);
    const ticket = await this.sessions.repo.db.$transaction((tx) =>
      joinQueue(tx, userId, input, hints ?? [], now),
    );
    await this.refresh(ticket, now);
    return ticket;
  }

  read(userId: string, id: string) {
    return this.sessions.repo.db.$transaction((tx) => pollTicket(tx, userId, id, new Date()));
  }

  async cancel(userId: string, id: string) {
    const now = new Date();
    const ticket = await this.sessions.repo.db.$transaction((tx) =>
      cancelTicket(tx, userId, id, now),
    );
    await this.refresh(ticket, now);
    return ticket;
  }
}
