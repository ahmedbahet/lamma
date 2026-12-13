'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { calls } from '@lamma/api-client';
import { events } from '@lamma/event-contracts';
import { Button, Card, EmptyState } from '@lamma/ui';
import type { CallAction } from '@lamma/validation';
import { clientId, useOnline } from '../messaging/common';
import { useSocketEvent } from '../realtime/provider';
import { LiveFeedback, LiveState, useLiveCopy, useLiveFeatures } from './common';
import { MediaPanel } from './media';

type CallView = Awaited<ReturnType<typeof calls.detail>>;
const labels = {
  RINGING: 'waiting',
  ACTIVE: 'active',
  DECLINED: 'declined',
  MISSED: 'missed',
  ENDED: 'ended',
} as const;
const modeLabel = { AUDIO: 'audio', VIDEO: 'video' } as const;
const callKey = (id: string) => ['calls', 'detail', id] as const;

function Names({ call }: { call: CallView }) {
  return (
    <span className="live-counts">
      {call.participants
        .filter((user) => user.id !== call.viewerId)
        .map((user) => (
          <bdi key={user.id}>{user.displayName}</bdi>
        ))}
    </span>
  );
}

export function CallLauncher({ people }: { people: { id: string; name: string }[] }) {
  const c = useLiveCopy();
  const mediaEnabled = useLiveFeatures().calls;
  const online = useOnline();
  const router = useRouter();
  const [selected, setSelected] = useState(() =>
    people.length <= 7 ? people.map(({ id }) => id) : [],
  );
  const pending = useRef<{ key: string; id: string } | null>(null);
  const mutation = useMutation({
    mutationFn: calls.start,
    onSuccess: ({ id }) => {
      pending.current = null;
      router.push('/calls/' + id);
    },
  });
  const enabled = online && selected.length > 0 && !mutation.isPending;
  function start(mode: 'AUDIO' | 'VIDEO') {
    const key = JSON.stringify([mode, ...selected]);
    if (pending.current?.key !== key) pending.current = { key, id: clientId() };
    mutation.mutate({ mode, invitees: selected, clientId: pending.current.id });
  }
  if (!mediaEnabled || !people.length) return null;
  return (
    <div className="live-actions">
      {people.length > 1 && (
        <details>
          <summary>{c.choosePeople}</summary>
          <div className="live-pick">
            {people.map(({ id, name }) => (
              <label key={id}>
                <input
                  type="checkbox"
                  checked={selected.includes(id)}
                  disabled={selected.length >= 7 && !selected.includes(id)}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setSelected((current) =>
                      checked ? [...current, id] : current.filter((entry) => entry !== id),
                    );
                  }}
                />
                <bdi>{name}</bdi>
              </label>
            ))}
          </div>
        </details>
      )}
      <Button type="button" disabled={!enabled} onClick={() => start('AUDIO')}>
        {c.audio}
      </Button>
      <Button type="button" disabled={!enabled} onClick={() => start('VIDEO')}>
        {c.video}
      </Button>
      <Link href="/calls/history">{c.callHistory}</Link>
      <LiveFeedback error={mutation.error} />
    </div>
  );
}

export function IncomingCall() {
  const c = useLiveCopy();
  const mediaEnabled = useLiveFeatures().calls;
  const path = usePathname();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['calls', 'incoming'],
    queryFn: calls.incoming,
    enabled: mediaEnabled,
    retry: false,
    refetchInterval: 3500,
  });
  useSocketEvent(
    events.callChanged,
    () => void client.invalidateQueries({ queryKey: ['calls', 'incoming'] }),
  );
  const incoming = query.data?.items.find(
    (item) => path !== '/calls/' + item.id && Date.parse(item.ringUntil) > Date.now(),
  );
  if (!mediaEnabled || !incoming) return null;
  return (
    <Card className="live-incoming" role="status">
      <Link className="live-card-link" href={'/calls/' + incoming.id}>
        {c.incoming} · {c[modeLabel[incoming.mode]]}
      </Link>
      <Names call={incoming} />
    </Card>
  );
}

export function CallHistory() {
  const c = useLiveCopy();
  const mediaEnabled = useLiveFeatures().calls;
  const query = useInfiniteQuery({
    queryKey: ['calls', 'history'],
    queryFn: ({ pageParam }) => calls.history(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
    enabled: mediaEnabled,
    retry: false,
  });
  const client = useQueryClient();
  useSocketEvent(
    events.callChanged,
    () => void client.invalidateQueries({ queryKey: ['calls', 'history'] }),
  );
  const list = query.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <section className="live-screen">
      <div className="live-toolbar">
        <Link href="/chats">{c.back}</Link>
      </div>
      <h1>{c.callHistory}</h1>
      <LiveState
        loading={mediaEnabled && query.isPending}
        error={mediaEnabled ? query.error : Error('DENIED')}
        retry={() => void query.refetch()}
      >
        {!list.length ? (
          <EmptyState>{c.noCalls}</EmptyState>
        ) : (
          <ul className="live-list">
            {list.map((call) => (
              <li key={call.id}>
                <Card>
                  <Link className="live-card-link" href={'/calls/' + call.id}>
                    {c[modeLabel[call.mode]]} · {c[labels[call.state]]}
                  </Link>
                  <Names call={call} />
                  <time dateTime={call.createdAt}>{new Date(call.createdAt).toLocaleString()}</time>
                </Card>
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
    </section>
  );
}

export function CallScreen({ id }: { id: string }) {
  const c = useLiveCopy();
  const mediaEnabled = useLiveFeatures().calls;
  const client = useQueryClient();
  const query = useQuery({
    queryKey: callKey(id),
    queryFn: () => calls.detail(id),
    enabled: mediaEnabled,
    retry: false,
    refetchInterval: (query) => (!query.state.data?.endedAt ? 2000 : false),
  });
  useSocketEvent(
    events.callChanged,
    () => void client.invalidateQueries({ queryKey: callKey(id) }),
  );
  return (
    <section className="live-screen">
      <div className="live-toolbar">
        <Link href="/calls/history">{c.callHistory}</Link>
      </div>
      <LiveState
        loading={mediaEnabled && query.isPending}
        error={mediaEnabled ? query.error : Error('DENIED')}
        retry={() => void query.refetch()}
      >
        {query.data && <CallBody call={query.data} />}
      </LiveState>
    </section>
  );
}

function CallBody({ call }: { call: CallView }) {
  const c = useLiveCopy();
  const client = useQueryClient();
  const online = useOnline();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  const action = useMutation({
    mutationFn: (op: CallAction['op']) => calls.act(call.id, { op }),
    onSuccess: (current) => {
      client.setQueryData(callKey(call.id), current);
      void client.invalidateQueries({ queryKey: ['calls', 'incoming'] });
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: callKey(call.id) });
    },
  });
  const pending = !online || action.isPending;
  const seconds = Math.max(0, Math.ceil((Date.parse(call.ringUntil) - now) / 1000));
  const duration = call.connectedAt
    ? Math.max(
        0,
        Math.floor(
          ((call.endedAt ? Date.parse(call.endedAt) : now) - Date.parse(call.connectedAt)) / 1000,
        ),
      )
    : 0;
  const expired = call.state === 'RINGING' && !seconds;
  const invited = call.viewerState === 'INVITED' && seconds > 0;
  const label = expired
    ? c.missed
    : call.viewerState === 'LEFT' && call.state === 'ACTIVE'
      ? c.left
      : c[labels[call.state]];
  return (
    <>
      <h1>{c[modeLabel[call.mode]]}</h1>
      <Names call={call} />
      <p role="status" data-testid="call-status" data-state={expired ? 'MISSED' : call.state}>
        {label}
      </p>
      {(call.state === 'RINGING' || invited) && !expired && (
        <p>
          {c.remaining} · {seconds.toLocaleString()}
        </p>
      )}
      {call.connectedAt && (
        <p>
          {c.duration} · {Math.floor(duration / 60)}:{String(duration % 60).padStart(2, '0')}
        </p>
      )}
      {invited && (
        <div className="live-actions">
          <Button type="button" disabled={pending} onClick={() => action.mutate('accept')}>
            {c.accept}
          </Button>
          <Button type="button" disabled={pending} onClick={() => action.mutate('decline')}>
            {c.decline}
          </Button>
        </div>
      )}
      {call.state === 'ACTIVE' && call.viewerState === 'ACCEPTED' && (
        <MediaPanel
          id={call.id}
          scope="call"
          people={call.participants}
          microphone
          video={call.mode === 'VIDEO'}
        />
      )}
      {call.viewerState === 'ACCEPTED' &&
        !expired &&
        (call.state === 'RINGING' || call.state === 'ACTIVE') && (
          <Button type="button" disabled={pending} onClick={() => action.mutate('hangup')}>
            {c.hangup}
          </Button>
        )}
      <LiveFeedback error={action.error} />
    </>
  );
}
