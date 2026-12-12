import { expect, it, vi } from 'vitest';
import type { MessageView } from '@lamma/validation';
import { refreshTimeline } from './timeline';

const item = (sequence: number, text = 'Fixture ' + sequence): MessageView => ({
  id: String(sequence),
  senderId: 'sender',
  senderName: 'Synthetic',
  clientId: null,
  sequence,
  text,
  replyToId: null,
  createdAt: new Date(0).toISOString(),
  editedAt: null,
  deleted: false,
  pinned: false,
  reactions: [],
  deliveredTo: null,
  readBy: null,
});
it('recovers every missed page, replaces edits, and removes hidden rows', async () => {
  const previous = { items: [item(1), item(2)], cursor: 2, earlierCursor: null, hasMore: false };
  const read = vi
    .fn()
    .mockResolvedValueOnce({
      items: [item(3), item(4)],
      cursor: 4,
      earlierCursor: null,
      hasMore: true,
    })
    .mockResolvedValueOnce({ items: [], cursor: 5, earlierCursor: null, hasMore: true })
    .mockResolvedValueOnce({ items: [item(6)], cursor: 6, earlierCursor: null, hasMore: false })
    .mockResolvedValueOnce({
      items: [item(1, 'Edited'), item(3)],
      cursor: 3,
      earlierCursor: null,
      hasMore: true,
    });
  const next = await refreshTimeline(read, previous);
  expect(read.mock.calls).toEqual([[{ after: 2 }], [{ after: 4 }], [{ after: 5 }], [{ after: 0 }]]);
  expect(next.items.map(({ sequence }) => sequence)).toEqual([1, 3, 4, 6]);
  expect(next.items[0]?.text).toBe('Edited');
  expect(next.cursor).toBe(6);
});

it('uses the latest page for the first open', async () => {
  const page = { items: [item(50)], cursor: 50, earlierCursor: 50, hasMore: false };
  const read = vi.fn().mockResolvedValue(page);
  expect(await refreshTimeline(read)).toBe(page);
  expect(read).toHaveBeenCalledWith();
});
