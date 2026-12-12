import type { chats } from '@lamma/api-client';

type Page = Awaited<ReturnType<typeof chats.messages>>;
type Reader = (input?: Parameters<typeof chats.messages>[1]) => Promise<Page>;

export async function refreshTimeline(read: Reader, previous?: Page): Promise<Page> {
  if (!previous) return read();
  // Recover every missed page before replacing the confirmed cursor.
  const missed = await after(read, previous.cursor);
  if (!previous.items.length && previous.earlierCursor === null && !previous.cursor)
    return { ...missed, earlierCursor: null };
  // Revalidate the displayed range so server edits and personal deletions replace stale rows.
  const base = previous.earlierCursor === null ? 0 : previous.earlierCursor - 1;
  const confirmed = await after(read, base, previous.cursor);
  return {
    ...missed,
    items: [...confirmed.items, ...missed.items],
    earlierCursor: previous.earlierCursor,
  };
}

async function after(read: Reader, from: number, until?: number): Promise<Page> {
  let cursor = from;
  const items: Page['items'] = [];
  for (;;) {
    const page = await read({ after: cursor });
    items.push(...page.items.filter((item) => until === undefined || item.sequence <= until));
    if (!page.hasMore || (until !== undefined && page.cursor >= until)) return { ...page, items };
    if (page.cursor <= cursor) throw Error('INVALID_CHAT_CURSOR');
    cursor = page.cursor;
  }
}
