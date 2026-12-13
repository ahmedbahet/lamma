'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { liveRooms, social } from '@lamma/api-client';
import { socialRoomCreate, socialRoomKind, type SocialRoomCreate } from '@lamma/validation';
import { Button, Card, EmptyState } from '@lamma/ui';
import { clientId, useOnline } from '../messaging/common';
import { LiveFeedback, LiveState, useLiveCopy, useLiveFeatures } from './common';

type RoomsList = 'live' | 'scheduled' | 'history';
const allKinds = socialRoomKind.options.filter((kind) => kind !== 'SPEED_DATING');

export function RoomLinks() {
  const c = useLiveCopy();
  return (
    <nav className="live-toolbar" aria-label={c.rooms}>
      <Link href="/rooms">{c.rooms}</Link>
      <Link href="/rooms/create">{c.create}</Link>
      <Link href="/rooms/scheduled">{c.scheduled}</Link>
      <Link href="/rooms/history">{c.roomHistory}</Link>
    </nav>
  );
}

export function RoomDirectory({ list }: { list: RoomsList }) {
  const c = useLiveCopy(),
    { voice_rooms: enabled } = useLiveFeatures();
  const query = useInfiniteQuery({
    queryKey: ['rooms', 'list', list],
    queryFn: ({ pageParam }) => liveRooms.list(list, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
    enabled,
    retry: false,
    refetchInterval: list === 'live' ? 12000 : false,
  });
  const rooms = query.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <section className="live-screen">
      {enabled && <RoomLinks />}
      <h1>{list === 'live' ? c.liveNow : list === 'history' ? c.roomHistory : c.scheduled}</h1>
      <LiveState
        loading={enabled && query.isPending}
        error={enabled ? query.error : Error('DENIED')}
        retry={() => void query.refetch()}
      >
        {!rooms.length ? (
          <EmptyState>{c.noRooms}</EmptyState>
        ) : (
          <ul className="live-list">
            {rooms.map((room) => (
              <li key={room.id}>
                <Card>
                  <Link className="live-card-link" href={'/rooms/' + room.id}>
                    <bdi>{room.title}</bdi>
                  </Link>
                  <p>
                    {c.kinds[room.kind]} · {room.language === 'ar-EG' ? c.arabic : c.english}
                  </p>
                  <p>
                    {c.host} <bdi>{room.owner.displayName}</bdi>
                  </p>
                  <p className="live-counts">
                    <span>
                      {c.speakers} {room.speakers}/{room.maxSpeakers}
                    </span>
                    <span>
                      {c.listeners} {room.listeners}/{room.maxListeners}
                    </span>
                  </p>
                  {room.startsAt && (
                    <time dateTime={room.startsAt}>{new Date(room.startsAt).toLocaleString()}</time>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
        {query.hasNextPage && (
          <Button
            type="button"
            onClick={() => void query.fetchNextPage()}
            disabled={query.isFetchingNextPage}
          >
            {c.more}
          </Button>
        )}
      </LiveState>
    </section>
  );
}

type RoomDraft = Omit<SocialRoomCreate, 'clientId'>;

export function RoomCreate() {
  const c = useLiveCopy(),
    { voice_rooms: enabled } = useLiveFeatures();
  const online = useOnline();
  const router = useRouter();
  const request = useRef('');
  const form = useForm<RoomDraft>({
    defaultValues: {
      kind: 'PUBLIC',
      title: '',
      description: '',
      language: 'ar-EG',
      communityId: '',
      startsAt: '',
    },
  });
  const kind = useWatch({ control: form.control, name: 'kind' });
  const scoped = kind === 'COMMUNITY' || kind === 'UNIVERSITY';
  const communities = useQuery({
    queryKey: ['rooms', 'communities'],
    queryFn: () => social.communities(),
    enabled: enabled && scoped,
    retry: false,
  });
  const create = useMutation({
    mutationFn: liveRooms.create,
    onSuccess: ({ id }) => router.push('/rooms/' + id),
  });
  const submit = form.handleSubmit((draft) => {
    form.clearErrors('root');
    const starts = draft.startsAt ? Date.parse(draft.startsAt) : NaN;
    const input = socialRoomCreate.safeParse({
      ...draft,
      clientId: (request.current ||= clientId()),
      communityId: scoped ? draft.communityId || undefined : undefined,
      startsAt:
        kind === 'SCHEDULED' && Number.isFinite(starts)
          ? new Date(starts).toISOString()
          : undefined,
    });
    if (!input.success) return form.setError('root', { message: c.failure });
    create.mutate(input.data);
  });
  return (
    <section className="live-screen">
      {enabled && <RoomLinks />}
      <h1>{c.create}</h1>
      <LiveState error={enabled ? null : Error('DENIED')}>
        <Card>
          <form
            className="live-form"
            onSubmit={submit}
            onChange={() => {
              request.current = '';
            }}
          >
            <label>
              {c.title}
              <input dir="auto" required maxLength={80} {...form.register('title')} />
            </label>
            <label>
              {c.description}
              <textarea dir="auto" maxLength={500} {...form.register('description')} />
            </label>
            <label>
              {c.type}
              <select {...form.register('kind')}>
                {allKinds.map((kind) => (
                  <option key={kind} value={kind}>
                    {c.kinds[kind]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {c.language}
              <select {...form.register('language')}>
                <option value="ar-EG">{c.arabic}</option>
                <option value="en">{c.english}</option>
              </select>
            </label>
            {scoped && (
              <LiveState
                loading={communities.isPending}
                error={communities.error}
                retry={() => void communities.refetch()}
              >
                <label>
                  {c.community}
                  <select required {...form.register('communityId')}>
                    <option value="">{c.select}</option>
                    {communities.data?.items
                      .filter(({ role }) => !!role)
                      .map(({ id, name }) => (
                        <option key={id} value={id} dir="auto">
                          {name}
                        </option>
                      ))}
                  </select>
                </label>
              </LiveState>
            )}
            {kind === 'SCHEDULED' && (
              <label>
                {c.starts}
                <input type="datetime-local" required {...form.register('startsAt')} />
              </label>
            )}
            {form.formState.errors.root && <p role="alert">{form.formState.errors.root.message}</p>}
            <LiveFeedback error={create.error} saved={create.isSuccess} />
            <Button type="submit" disabled={!online || create.isPending}>
              {c.create}
            </Button>
          </form>
        </Card>
      </LiveState>
    </section>
  );
}
