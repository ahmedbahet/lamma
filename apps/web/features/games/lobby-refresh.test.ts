import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { randomUUIDv7 } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import type { RoomView } from '@lamma/validation';
import { refreshLobby } from './lobby-refresh';

function lobby() {
  const roomId = randomUUIDv7(), memberId = randomUUIDv7();
  const initial: RoomView = {
    roomId, memberId, phase: 'LOBBY', matchId: null, kind: 'PRIVATE_CASUAL',
    slug: 'draw-and-guess', version: '1',
    settings: { limit: 10, rounds: 2, timerMs: 20000, categories: [], difficulty: 'easy', chat: false, spectators: false },
    members: [{ id: memberId, host: true, ready: false }],
  };
  const client = new QueryClient();
  const queryKey = ['games', 'room', roomId];
  const fetch = vi.fn<() => Promise<RoomView>>();
  const observer = new QueryObserver(client, {
    queryKey, queryFn: fetch, initialData: initial, staleTime: Infinity, retry: false,
  });
  const unsubscribe = observer.subscribe(() => {});
  return {
    initial, fetch, observer, unsubscribe,
    hint: (next: RoomView) => refreshLobby(client, roomId, next),
    data: () => client.getQueryData(queryKey),
  };
}

it('shares a single HTTP read for ten concurrent hints and skips matching socket and mutation echoes', async () => {
  const { initial, fetch, data, hint, unsubscribe } = lobby();
  try {
    const ready = { ...initial, members: initial.members.map(m => ({ ...m, ready: true })) };
    fetch.mockResolvedValue(ready);
    await Promise.all(Array.from({ length: 10 }, () => hint(ready)));
    await hint({ ...ready, code: randomUUIDv7() });
    await hint({ ...initial, roomId: randomUUIDv7() });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(data()).toEqual(ready);
  } finally {
    unsubscribe();
  }
});

it('follows an older poll with one shared refresh and never restores a stale lobby after start', async () => {
  const { initial, fetch, observer, data, hint, unsubscribe } = lobby();
  try {
    const started: RoomView = { ...initial, phase: 'STARTED', matchId: randomUUIDv7() };
    let resolve!: (r: RoomView) => void;
    const poll = new Promise<RoomView>(r => { resolve = r; });
    fetch.mockReturnValueOnce(poll).mockResolvedValue(started);
    const pending = observer.refetch();
    const updates = Array.from({ length: 10 }, () => hint(started));
    expect(fetch).toHaveBeenCalledTimes(1);
    resolve(initial);
    await Promise.all([pending, ...updates]);
    await hint(initial);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(data()).toEqual(started);
  } finally {
    unsubscribe();
  }
});

it('keeps a denied HTTP response authoritative instead of trusting the socket payload', async () => {
  const { initial, fetch, observer, data, hint, unsubscribe } = lobby();
  try {
    fetch.mockRejectedValue(new Error('NOT_FOUND'));
    await hint({ ...initial, phase: 'STARTED', matchId: randomUUIDv7() });
    expect(observer.getCurrentResult().isError).toBe(true);
    expect(data()).toEqual(initial);
    expect(fetch).toHaveBeenCalledTimes(1);
  } finally {
    unsubscribe();
  }
});
