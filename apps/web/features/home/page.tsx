'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useContext, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { House, Plus } from 'lucide-react';
import { home } from '@lamma/api-client';
import { gameCopy, homeCopy, load } from '@lamma/localization';
import {
  activityItem,
  storyEmoji,
  storyReasons,
  type ActivityAction,
  type FeedMode,
} from '@lamma/validation';
import { Button, Card, EmptyState, ErrorState, Input, Toast } from '@lamma/ui';
import { LocaleContext, Placeholder } from '../shell';
import { useLiveCopy, useLiveFeatures } from '../live/common';
import { MoreStories, StoryProvider, StoryState, useStoryCopy } from '../stories/common';
import './home.css';

function useHomeCopy() {
  const locale = useContext(LocaleContext);
  const games = gameCopy[locale];
  const copy = homeCopy[locale];
  return {
    locale,
    copy,
    game: (slug: string) => {
      const title = Object.hasOwn(games, slug) ? games[slug as keyof typeof games] : undefined;
      return typeof title === 'string' ? title : copy.game;
    },
  };
}

export function HomePage() {
  return (
    <StoryProvider>
      <Home />
    </StoryProvider>
  );
}

function Home() {
  const { locale, copy: c, game } = useHomeCopy();
  const s = useStoryCopy();
  const l = useLiveCopy();
  const { voice_rooms: roomsEnabled } = useLiveFeatures();
  const q = useQuery({
    queryKey: ['home', 'overview'],
    queryFn: home.overview,
    refetchInterval: 30000,
  });
  if (q.error?.message === 'DENIED') return <Placeholder page="home" />;
  const data = q.data;
  const featured = (title: string, items: NonNullable<typeof data>['featured'], empty: string) => (
    <Card>
      <h2>{title}</h2>
      {!items.length ? (
        <EmptyState>{empty}</EmptyState>
      ) : (
        <ul className="home-list">
          {items.map((item) => (
            <li key={item.id}>
              <Link href={'/games/' + item.slug}>
                <bdi>{locale === 'ar-EG' ? item.titleAr : item.titleEn}</bdi>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
  return (
    <>
      <h1>
        <House />
        {load(locale).t('home')}
      </h1>
      <StoryState loading={q.isPending} error={q.error} retry={() => void q.refetch()}>
        {data && (
          <div className="home-dashboard">
            <p className="home-greeting">
              {c.greeting} <bdi>{data.displayName}</bdi>
            </p>
            <Card>
              <div className="home-row">
                <h2>{c.stories}</h2>
                <Link href="/stories/archive">{s.archive}</Link>
              </div>
              <ul className="home-story-bar">
                <li>
                  <Link className="home-story-circle" href="/stories/create">
                    <Plus aria-hidden="true" />
                    <span>{s.create}</span>
                  </Link>
                </li>
                {data.stories.map(({ id, owner, seen }) => (
                  <li key={id}>
                    <Link
                      className="home-story-circle"
                      href={'/stories/view/' + id}
                      data-seen={seen}
                    >
                      <span aria-hidden="true">{Array.from(owner.displayName.trim())[0]}</span>
                      <bdi>{owner.displayName}</bdi>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
            <div className="home-grid">
              {featured(c.featured, data.featured, c.noFeatured)}
              <Card>
                <h2>{c.continue}</h2>
                {!data.continuing.length ? (
                  <EmptyState>{c.noGames}</EmptyState>
                ) : (
                  <ul className="home-list">
                    {data.continuing.map(({ id, slug }) => (
                      <li key={id}>
                        <Link href={'/game-room/' + id}>{game(slug)}</Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card>
                <h2>{c.online}</h2>
                {!data.onlineFriends.length ? (
                  <EmptyState>{c.noOnline}</EmptyState>
                ) : (
                  <ul className="home-list">
                    {data.onlineFriends.map(({ id, username, displayName }) => (
                      <li key={id}>
                        <Link href={'/u/' + encodeURIComponent(username)}>
                          <bdi>{displayName}</bdi>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              {roomsEnabled && (
                <Card>
                  <div className="home-row">
                    <h2>{c.live}</h2>
                    <Link href="/rooms">{l.rooms}</Link>
                  </div>
                  {data.liveRooms.length ? (
                    <ul className="home-list">
                      {data.liveRooms.map(({ id, title }) => (
                        <li key={id}>
                          <Link href={'/rooms/' + id}>
                            <bdi>{title}</bdi>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState>{c.noLive}</EmptyState>
                  )}
                </Card>
              )}
              {featured(c.challenges, data.dailyChallenges, c.noChallenges)}
            </div>
            <Card>
              <div className="home-row">
                <h2>{c.activity}</h2>
                <Link href="/activity">{c.allActivity}</Link>
              </div>
              <Feed preview />
            </Card>
          </div>
        )}
      </StoryState>
    </>
  );
}

export function ActivityPage() {
  return (
    <StoryProvider>
      <Activity />
    </StoryProvider>
  );
}
function Activity() {
  const { copy: c } = useHomeCopy();
  return (
    <div className="home-dashboard">
      <h1>{c.activity}</h1>
      <FeedControls />
      <Feed />
    </div>
  );
}

function FeedControls() {
  const { copy: c, locale } = useHomeCopy();
  const s = useStoryCopy();
  const queryClient = useQueryClient();
  const key = ['home', 'feed-settings'];
  const settings = useQuery({ queryKey: key, queryFn: home.feedSettings });
  const save = useMutation({
    mutationFn: (mode: FeedMode) => home.setFeedMode(mode),
    onSuccess: (result) => {
      queryClient.setQueryData(key, result);
      return queryClient.resetQueries({ queryKey: ['home', 'activity'] });
    },
  });
  return (
    <StoryState
      loading={settings.isPending}
      error={settings.error}
      retry={() => void settings.refetch()}
    >
      {settings.data && (
        <Card>
          <fieldset className="home-row">
            <legend>{c.order}</legend>
            {(['personalized', 'chronological'] as const).map((mode) => (
              <Button
                key={mode}
                disabled={save.isPending}
                aria-pressed={settings.data?.mode === mode}
                onClick={() => save.mutate(mode)}
              >
                {c[mode]}
              </Button>
            ))}
          </fieldset>
          <details>
            <summary>{c.ranking}</summary>
            <ul>
              {Object.entries(settings.data.weights).map(([signal, weight]) => (
                <li key={signal}>
                  {c[signal as keyof typeof settings.data.weights]}{' '}
                  <bdi>
                    {new Intl.NumberFormat(locale, { style: 'percent' }).format(weight / 100)}
                  </bdi>
                </li>
              ))}
            </ul>
          </details>
          {save.error && (
            <ErrorState
              label={s.retry}
              retry={() => {
                if (save.variables) save.mutate(save.variables);
              }}
            >
              {s.failure}
            </ErrorState>
          )}
          {save.isSuccess && <Toast>{s.saved}</Toast>}
        </Card>
      )}
    </StoryState>
  );
}

function Feed({ preview = false }: { preview?: boolean }) {
  const { copy: c } = useHomeCopy();
  const q = useInfiniteQuery({
    queryKey: ['home', 'activity'],
    initialPageParam: undefined as { cursor: string; snapshotAt: string } | undefined,
    queryFn: ({ pageParam }) => home.activity(pageParam),
    getNextPageParam: (page) =>
      page.nextCursor ? { cursor: page.nextCursor, snapshotAt: page.snapshotAt } : undefined,
  });
  const items = q.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <StoryState loading={q.isPending} error={q.error} retry={() => void q.refetch()}>
      {!items.length && <EmptyState>{c.noActivity}</EmptyState>}
      <ul className="home-list">
        {(preview ? items.slice(0, 4) : items).map((item) => (
          <li key={item.id}>
            <FeedItem item={item} preview={preview} />
          </li>
        ))}
      </ul>
      {!preview && q.hasNextPage && (
        <MoreStories busy={q.isFetchingNextPage} more={() => void q.fetchNextPage()} />
      )}
    </StoryState>
  );
}

function FeedItem({
  item,
  preview,
}: {
  item: ReturnType<typeof activityItem.parse>;
  preview: boolean;
}) {
  const { copy: c, locale, game } = useHomeCopy();
  return (
    <article className="home-feed-item">
      <p>
        <Link href={'/u/' + encodeURIComponent(item.actor.username)}>
          <bdi>{item.actor.displayName}</bdi>
        </Link>{' '}
        {c[item.kind]} <Link href={'/games/' + item.slug}>{game(item.slug)}</Link>
      </p>
      <time dateTime={item.occurredAt}>
        {new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(item.occurredAt))}
      </time>
      {!preview && <FeedActions item={item} />}
    </article>
  );
}

function FeedActions({ item }: { item: ReturnType<typeof activityItem.parse> }) {
  const { copy: c } = useHomeCopy();
  const s = useStoryCopy();
  const client = useQueryClient();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const comment = useForm<{ text: string }>({ defaultValues: { text: '' } });
  const report = useForm<{ reason: (typeof storyReasons.options)[number] }>({
    defaultValues: { reason: 'spam' },
  });
  const comments = useQuery({
    queryKey: ['home', 'comments', item.id],
    queryFn: () => home.comments(item.id),
    enabled: open,
  });
  const action = useMutation({
    mutationFn: (input: ActivityAction) => home.action(item.id, input),
    onSuccess: ({ roomId }, input) => {
      if (roomId) router.push('/game-room/' + roomId);
      if (input.op === 'comment') {
        comment.reset();
        void comments.refetch();
      }
      if (['react', 'hide', 'mute'].includes(input.op))
        void client.invalidateQueries({ queryKey: ['home'] });
    },
  });
  return (
    <>
      <div className="home-row">
        {item.roomId && (
          <Button disabled={action.isPending} onClick={() => action.mutate({ op: 'join' })}>
            {c.join}
          </Button>
        )}
        <Button aria-expanded={open} onClick={() => setOpen(!open)}>
          {c.comments}
        </Button>
        {storyEmoji.options.map((emoji) => (
          <Button
            key={emoji}
            disabled={action.isPending}
            aria-label={s.react + ' ' + emoji}
            aria-pressed={item.reacted === emoji}
            onClick={() => action.mutate({ op: 'react', emoji })}
          >
            {emoji}
          </Button>
        ))}
      </div>
      {open && (
        <div className="story-fields">
          <StoryState
            loading={comments.isPending}
            error={comments.error}
            retry={() => void comments.refetch()}
          >
            {comments.data?.length ? (
              <ul>
                {comments.data.map((row) => (
                  <li key={row.id}>
                    <bdi>{row.actor.displayName}</bdi>
                    <p dir="auto">{row.text}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState>{c.noComments}</EmptyState>
            )}
          </StoryState>
          <form
            onSubmit={comment.handleSubmit(({ text }) =>
              action.mutate({ op: 'comment', text, clientId: crypto.randomUUID() }),
            )}
          >
            <label>
              {c.comment}
              <Input
                dir="auto"
                maxLength={500}
                required
                {...comment.register('text', { required: true })}
              />
            </label>
            <Button disabled={action.isPending} type="submit">
              {c.send}
            </Button>
          </form>
        </div>
      )}
      <details>
        <summary>{c.actions}</summary>
        <div className="home-row">
          <Button disabled={action.isPending} onClick={() => action.mutate({ op: 'hide' })}>
            {c.hide}
          </Button>
          <Button disabled={action.isPending} onClick={() => action.mutate({ op: 'mute' })}>
            {c.mute}
          </Button>
        </div>
        <form
          onSubmit={report.handleSubmit(({ reason }) => action.mutate({ op: 'report', reason }))}
        >
          <label>
            {s.reason}
            <select {...report.register('reason')}>
              {storyReasons.options.map((reason) => (
                <option key={reason} value={reason}>
                  {s[reason]}
                </option>
              ))}
            </select>
          </label>
          <Button disabled={action.isPending} type="submit">
            {s.report}
          </Button>
        </form>
      </details>
      {action.isSuccess && <Toast>{s.saved}</Toast>}
      {action.error && (
        <ErrorState
          label={s.retry}
          retry={() => {
            if (action.variables) action.mutate(action.variables);
          }}
        >
          {s.failure}
        </ErrorState>
      )}
    </>
  );
}
