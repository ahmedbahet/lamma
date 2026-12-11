import type { DurableEvent } from '@lamma/event-contracts';
export function replay(
  load: (since: number) => Promise<{ events: DurableEvent[]; nextCursor: number | null }>,
  receive: (e: DurableEvent) => void,
) {
  let cursor = 0;
  let running: Promise<void> | undefined;
  let again = false;
  function accept(e: DurableEvent) {
    if (e.sequence !== cursor + 1) return false;
    cursor = e.sequence;
    receive(e);
    return true;
  }
  async function drain() {
    do {
      again = false;
      const page = await load(cursor);
      for (const e of page.events)
        if (e.sequence > cursor && !accept(e)) throw Error('INVALID_SEQUENCE');
      if (page.nextCursor) again = true;
    } while (again);
  }
  function sync() {
    if (running) {
      again = true;
      return running;
    }
    running = drain().finally(() => {
      running = undefined;
    });
    return running;
  }
  return {
    sync,
    async live(e: DurableEvent) {
      if (e.sequence > cursor && !accept(e)) await sync();
    },
  };
}
