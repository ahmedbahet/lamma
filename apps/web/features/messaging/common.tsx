'use client';

import { useCallback, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { events } from '@lamma/event-contracts';
import { social } from '@lamma/api-client';
import { chatCopy } from '@lamma/localization';
import { Button, EmptyState, ErrorState, Skeleton, Toast } from '@lamma/ui';
import { LocaleContext } from '../shell';
import { useGameSocket, useSocketEvent } from '../realtime/provider';
import './messaging.css';

export const useChatCopy = () => chatCopy[useContext(LocaleContext)];

export function clientId() {
  const time = Date.now().toString(16).padStart(12, '0');
  return time.slice(0, 8) + '-' + time.slice(8) + '-7' + crypto.randomUUID().slice(15);
}

const online = () => navigator.onLine;
const defaultOnline = () => true;
function subscribe(set: () => void) {
  window.addEventListener('online', set);
  window.addEventListener('offline', set);
  return () => {
    window.removeEventListener('online', set);
    window.removeEventListener('offline', set);
  };
}
export const useOnline = () => useSyncExternalStore(subscribe, online, defaultOnline);

export function useChatUpdates() {
  const client = useQueryClient();
  const socket = useGameSocket();
  const refresh = useCallback(
    () => void client.invalidateQueries({ queryKey: ['chats'] }),
    [client],
  );
  useSocketEvent(events.chatChanged, refresh);
  useEffect(() => {
    socket?.on('connect', refresh);
    return () => {
      socket?.off('connect', refresh);
    };
  }, [socket, refresh]);
  return refresh;
}

export function ChatState({
  waiting,
  failure,
  retry,
  children,
}: {
  waiting: boolean;
  failure: Error | null;
  retry: () => void;
  children: ReactNode;
}) {
  const c = useChatCopy();
  if (waiting) return <Skeleton label={c.loading} />;
  if (failure)
    return (
      <ErrorState label={c.retry} retry={retry}>
        {['DENIED', 'NOT_FOUND'].includes(failure.message) ? c.denied : c.unavailable}
      </ErrorState>
    );
  return children;
}

export function ChatFeedback({
  failure,
  success,
  invalid = false,
  retry,
}: {
  failure: Error | null;
  success?: boolean;
  invalid?: boolean;
  retry: () => void;
}) {
  const c = useChatCopy();
  if (invalid) return <p role="alert">{c.invalid}</p>;
  if (failure)
    return (
      <ErrorState label={c.retry} retry={retry}>
        {failure.message === 'RATE_LIMITED'
          ? c.limited
          : failure.message === 'CONFLICT'
            ? c.conflict
            : c.failed}
      </ErrorState>
    );
  return success ? <Toast>{c.saved}</Toast> : null;
}

export function Avatar({ name }: { name: string }) {
  return (
    <span className="chat-avatar" aria-hidden="true">
      {[...name.trim()][0] ?? '•'}
    </span>
  );
}

export function FriendsPicker({
  label,
  render,
}: {
  label: string;
  render: (friend: { id: string; name: string }) => ReactNode;
}) {
  const c = useChatCopy();
  const query = useInfiniteQuery({
    queryKey: ['social', 'friends', 'chat-picker'],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => social.friends(pageParam),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
  });
  const friends = query.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <fieldset className="chat-picker">
      <legend>{label}</legend>
      <ChatState waiting={query.isPending} failure={query.error} retry={() => void query.refetch()}>
        {friends.length ? (
          friends.map((friend) => (
            <div key={friend.userId}>
              {render({ id: friend.userId, name: friend.peer?.displayName ?? c.genericPerson })}
            </div>
          ))
        ) : (
          <EmptyState>{c.emptyFriends}</EmptyState>
        )}
        {query.hasNextPage && (
          <Button disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
            {c.more}
          </Button>
        )}
      </ChatState>
    </fieldset>
  );
}
