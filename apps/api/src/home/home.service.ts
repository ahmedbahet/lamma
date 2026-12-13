import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { SessionService } from '../auth/session.service';
import { overview } from './home.repository';
import { listRooms } from '../social-rooms/social-rooms.repository';

export function presenceConnection(url: string) {
  const cache = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    commandTimeout: 700,
  });
  cache.on('error', () => {
    /* A missing presence signal is treated as offline. */
  });
  return cache;
}

@Injectable()
export class HomeService implements OnModuleDestroy {
  private readonly cache = process.env.REDIS_URL
    ? presenceConnection(process.env.REDIS_URL)
    : undefined;

  constructor(@Inject(SessionService) private readonly sessions: SessionService) {}

  onModuleDestroy() {
    this.cache?.disconnect();
  }

  async overview(viewer: string) {
    const db = this.sessions.repo.db;
    const [{ friends, ...data }, rooms] = await Promise.all([
      overview(db, viewer),
      process.env.NODE_ENV === 'production' ? null : listRooms(db, viewer, { limit: 4 }, 'live'),
    ]);
    const scores = friends.length
      ? await this.cache
          ?.zmscore('presence:expiry', ...friends.map(({ id }) => id))
          .catch(() => undefined)
      : undefined;
    const now = Date.now();
    return {
      ...data,
      onlineFriends: friends.filter((_, i) => Number(scores?.[i]) > now).slice(0, 20),
      liveRooms: rooms?.items.map(({ id, title }) => ({ id, title })) ?? [],
      dailyChallenges: [],
    };
  }
}
