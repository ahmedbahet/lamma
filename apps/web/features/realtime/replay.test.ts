import { it, expect } from 'vitest';
import { events, type DurableEvent } from '@lamma/event-contracts';
import { replay } from './replay';
it('drains missed pages and suppresses duplicate live and overlapping replay events', async () => {
  const ids: number[] = [];
  const event = (sequence: number) => ({ sequence, eventType: events.newLogin }) as DurableEvent;
  const stream = replay(
    async (since) => ({
      events: [1, 2, 3, 4]
        .filter((i) => i > since)
        .slice(0, 2)
        .map(event),
      nextCursor: since < 2 ? 2 : null,
    }),
    (e) => ids.push(e.sequence),
  );
  await stream.live(event(1));
  await Promise.all([stream.sync(), stream.live(event(4)), stream.live(event(2))]);
  await stream.live(event(4));
  await stream.live(event(5));
  expect(ids).toEqual([1, 2, 3, 4, 5]);
});
