'use client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  useInfiniteQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  events,
  chatTyping,
  durableEvent,
  presenceChanged,
  roomActivityChanged,
  type EventEnvelope,
} from '@lamma/event-contracts';
import { notices } from '@lamma/api-client';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
const Connection = createContext<Socket | null>(null);
export const useGameSocket = () => useContext(Connection);
import { replay } from './replay';
const Bus = createContext<Set<(event: EventEnvelope) => void> | null>(null);
export function useSocketEvent(
  name: (typeof events)[keyof typeof events],
  onEvent: (event: EventEnvelope) => void,
) {
  const bus = useContext(Bus);
  useEffect(() => {
    const listen = (event: EventEnvelope) => {
      if (event.eventType === name) onEvent(event);
    };
    bus?.add(listen);
    return () => {
      bus?.delete(listen);
    };
  }, [bus, name, onEvent]);
}
const key = ['notifications', 'inbox', {}] as const;
export function useInbox() {
  return useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => notices.list(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor,
    retry: false,
    staleTime: 10000,
    refetchInterval: 60000,
  });
}
export function UnreadBadge() {
  const query = useInbox(),
    client = useQueryClient();
  useSocketEvent(
    events.notificationCreated,
    () => void client.invalidateQueries({ queryKey: key }),
  );
  const count = query.data?.pages[0]?.unread;
  return count && !query.error ? (
    <span className="noticeBadge" aria-live="polite">
      {count.toLocaleString()}
    </span>
  ) : null;
}
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const [connection, setConnection] = useState<Socket | null>(null);
  const [client] = useState(() => new QueryClient());
  const [bus] = useState(() => new Set<(event: EventEnvelope) => void>());
  useEffect(() => {
    const url =
      process.env.NEXT_PUBLIC_REALTIME_URL ??
      (process.env.NODE_ENV === 'production'
        ? location.origin
        : location.protocol + '//' + location.hostname + ':4001');
    const socket = io(url, {
      transports: ['websocket'],
      withCredentials: true,
      autoConnect: false,
    });
    let active = true;
    const send = (event: EventEnvelope) => {
      if (active) bus.forEach((fn) => fn(event));
    };
    const stream = replay(notices.sync, send);
    const sync = () => {
      if (socket.connected) void stream.sync().catch(() => {});
    };
    socket.on('connect', () => {
      sync();
      void client.invalidateQueries({ queryKey: key });
    });
    socket.on('disconnect', (reason) => {
      if (reason === 'io server disconnect') {
        client.removeQueries({ queryKey: key });
        void client.invalidateQueries({ queryKey: key });
      }
    });
    socket.on('connect_error', (err) => {
      if (err.message === 'DENIED') void client.invalidateQueries({ queryKey: key });
    });
    socket.onAny((name, raw) => {
      const schema =
        name === events.presenceChanged
          ? presenceChanged
          : name === events.chatTyping
            ? chatTyping
            : name === events.roomActivityChanged
              ? roomActivityChanged
              : durableEvent;
      const result = schema.safeParse(raw);
      if (!result.success || name !== result.data.eventType) return;
      if (
        result.data.eventType === events.presenceChanged ||
        result.data.eventType === events.chatTyping ||
        result.data.eventType === events.roomActivityChanged
      )
        send(result.data);
      else void stream.live(result.data).catch(sync);
    });
    setConnection(socket);
    socket.connect();
    const tick = setInterval(sync, 30000);
    return () => {
      active = false;
      clearInterval(tick);
      socket.disconnect();
      client.clear();
    };
  }, [bus, client]);
  return (
    <QueryClientProvider client={client}>
      <Connection.Provider value={connection}>
        <Bus.Provider value={bus}>{children}</Bus.Provider>
      </Connection.Provider>
    </QueryClientProvider>
  );
}
