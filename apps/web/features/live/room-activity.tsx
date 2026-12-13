'use client';

import { useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { liveRooms } from '@lamma/api-client';
import {
  events,
  roomActivityAck,
  roomActivitySubmit,
  roomReaction,
  type RoomActivityIntent,
} from '@lamma/event-contracts';
import { Button, Card, EmptyState } from '@lamma/ui';
import { clientId, useOnline } from '../messaging/common';
import { useGameSocket, useSocketEvent } from '../realtime/provider';
import { LiveFeedback, LiveState, useLiveCopy } from './common';

export function useRoomSend(id: string) {
  const socket = useGameSocket();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: Omit<RoomActivityIntent, 'roomId'>) => {
      if (!socket?.connected) throw Error('UNAVAILABLE');
      const data = roomActivitySubmit.parse({ ...input, roomId: id });
      const ack = roomActivityAck.parse(
        await socket.timeout(6000).emitWithAck(events.roomActivitySubmit, data),
      );
      if (!ack.ok) throw Error(ack.code);
      return ack;
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['rooms', 'activity', id] });
    },
  });
}

export function RoomActivity({ id, chatEnabled }: { id: string; chatEnabled: boolean }) {
  const c = useLiveCopy();
  const router = useRouter();
  const online = useOnline();
  const client = useQueryClient();
  const key = ['rooms', 'activity', id] as const;
  const query = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => liveRooms.activity(id, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
    retry: false,
    refetchInterval: 10000,
  });
  useSocketEvent(events.roomActivityChanged, (event) => {
    if (event.aggregateId === id) void client.invalidateQueries({ queryKey: key });
  });
  const game = useMutation({
    mutationFn: (activityId: string) => liveRooms.joinGame(id, activityId),
    onSuccess: ({ gameRoomId }) => {
      if (gameRoomId) router.push('/game-room/' + gameRoomId);
    },
  });
  const send = useRoomSend(id);
  const form = useForm({ defaultValues: { text: '' } });
  const draftId = useRef('');
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <Card className="live-feed">
      <h2>{c.chat}</h2>
      <LiveState loading={query.isPending} error={query.error} retry={() => void query.refetch()}>
        {!items.length ? (
          <EmptyState>{c.noMessages}</EmptyState>
        ) : (
          <ul className="live-list" aria-live="polite">
            {items.map((item) => (
              <li key={item.id}>
                <strong>
                  <bdi>{item.author.displayName}</bdi>
                </strong>{' '}
                {item.kind === 'TEXT' ? (
                  <span dir="auto">{item.text}</span>
                ) : item.kind === 'REACTION' ? (
                  <span>{item.reaction}</span>
                ) : (
                  <span>
                    {c.gameInvite}{' '}
                    <Button
                      type="button"
                      disabled={!online || game.isPending}
                      onClick={() => game.mutate(item.id)}
                    >
                      {c.joinGame}
                    </Button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {query.hasNextPage && (
          <Button
            type="button"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {c.more}
          </Button>
        )}
      </LiveState>
      {chatEnabled ? (
        <>
          <form
            className="live-form"
            onSubmit={form.handleSubmit(({ text }) => {
              if (!text.trim()) return;
              send.mutate(
                { clientId: (draftId.current ||= clientId()), content: { kind: 'TEXT', text } },
                {
                  onSuccess: () => {
                    form.reset();
                    draftId.current = '';
                  },
                },
              );
            })}
          >
            <label>
              {c.message}
              <input
                dir="auto"
                maxLength={500}
                required
                {...form.register('text', {
                  onChange: () => {
                    draftId.current = '';
                  },
                })}
              />
            </label>
            <Button type="submit" disabled={!online || send.isPending}>
              {c.send}
            </Button>
          </form>
          <div className="live-actions">
            {roomReaction.options.map((reaction) => (
              <Button
                type="button"
                key={reaction}
                disabled={!online || send.isPending}
                onClick={() =>
                  send.mutate({ clientId: clientId(), content: { kind: 'REACTION', reaction } })
                }
              >
                {reaction}
              </Button>
            ))}
          </div>
        </>
      ) : (
        <p>{c.chatOff}</p>
      )}
      <LiveFeedback error={send.error || game.error} saved={send.isSuccess} />
    </Card>
  );
}
