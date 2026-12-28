'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useContext, useEffect, useRef, useState } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { uploadHeaders, profiles, social, stories } from '@lamma/api-client';
import {
  storyAudience,
  storyBackground,
  type StoryDrawing,
  type StoryPublish,
} from '@lamma/validation';
import { gameCopy } from '@lamma/localization';
import { LocaleContext } from '../shell';
import { Button, Card, ErrorState, Input, Toast } from '@lamma/ui';
import { MoreStories, StoryOffline, StoryState, useStoryCopy } from './common';

const StoryPhoto = dynamic(() => import('./photo').then(({ StoryPhoto }) => StoryPhoto), {
  ssr: false,
});
const StoryDrawingCanvas = dynamic(
  () => import('./drawing').then(({ StoryDrawingCanvas }) => StoryDrawingCanvas),
  { ssr: false },
);
const emojis = ['❤️', '😂', '🔥', '👏'] as const;

type Fields = {
  text: string;
  background: NonNullable<StoryPublish['background']>;
  audience: StoryPublish['audience'];
  kind: 'none' | 'emoji' | 'poll' | 'question' | 'game' | 'room' | 'achievement' | 'drawing';
  emoji: (typeof emojis)[number];
  stickerValue: string;
  first: string;
  second: string;
  start: number;
  duration: number;
};

export function StoryEditor() {
  const [cache] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return (
    <QueryClientProvider client={cache}>
      <Editor />
    </QueryClientProvider>
  );
}

function Editor() {
  const c = useStoryCopy();
  const canvas = useRef<HTMLCanvasElement>(null);
  const requestId = useRef<string | undefined>(undefined);
  const uploaded = useRef<{ file: File; edit: string; id: string } | undefined>(undefined);
  const [file, setFile] = useState<File>();
  const [videoUrl, setVideoUrl] = useState('');
  const [zoom, setZoom] = useState(100);
  const [bad, setBad] = useState(false);
  const [drawing, setDrawing] = useState<StoryDrawing>([]);
  const [preview, setPreview] = useState(false);
  const [recipients, setRecipients] = useState<string[]>([]);
  const [exclusions, setExclusions] = useState<string[]>([]);
  const video = !!file?.type.startsWith('video/');
  const form = useForm<Fields>({
    defaultValues: {
      text: '',
      background: 'violet',
      audience: 'FRIENDS',
      kind: 'none',
      emoji: '❤️',
      stickerValue: '',
      first: '',
      second: '',
      start: 0,
      duration: 30,
    },
  });
  const [text, background, audience, kind, stickerValue, emoji] = form.watch([
    'text',
    'background',
    'audience',
    'kind',
    'stickerValue',
    'emoji',
  ]);
  useEffect(() => {
    if (!file || !video) return;
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file, video]);
  const publish = useMutation({
    mutationFn: async (details: Fields) => {
      requestId.current ??= crypto.randomUUID();
      const sticker =
        details.kind === 'drawing'
          ? ({ kind: 'drawing', lines: drawing } as const)
          : details.kind === 'emoji'
            ? ({ kind: 'emoji', emoji: details.emoji } as const)
            : details.kind === 'game'
              ? ({ kind: 'game', slug: details.stickerValue } as const)
              : details.kind === 'room'
                ? ({ kind: 'room', roomId: details.stickerValue } as const)
                : details.kind === 'question' || details.kind === 'achievement'
                  ? { kind: details.kind, text: details.stickerValue }
                  : undefined;
      const draft: StoryPublish = {
        clientId: requestId.current,
        text: details.text,
        background: details.background,
        audience: details.audience,
        recipients: details.audience === 'CUSTOM' ? recipients : [],
        exclusions,
        sticker,
        poll:
          details.kind === 'poll'
            ? { question: details.stickerValue, options: [details.first, details.second] }
            : undefined,
      };
      if (!file) return stories.publish(draft);
      const edit = video ? details.start + ':' + details.duration : String(zoom);
      let assetId =
        uploaded.current?.file === file && uploaded.current.edit === edit
          ? uploaded.current.id
          : undefined;
      if (!assetId) {
        const blob = video ? file : await cropPhoto(canvas.current);
        const trim = video
          ? {
              startMs: Math.round(details.start * 1000),
              durationMs: Math.round(details.duration * 1000),
            }
          : undefined;
        assetId = await upload(blob, trim);
        uploaded.current = { file, edit, id: assetId };
      }
      return stories.publish({ ...draft, assetId });
    },
  });
  const error = publish.error;
  function selectFile(next?: File) {
    setBad(
      !!next &&
        (next.size > (next.type.startsWith('video/') ? 31457280 : 15728640) ||
          !/^(image\/(jpeg|png|webp)|video\/(mp4|webm|quicktime))$/.test(next.type)),
    );
    setFile(next);
    setZoom(100);
    publish.reset();
  }

  return (
    <section className="stories">
      <div className="story-actions">
        <h1>{c.create}</h1>
        <Link href="/stories/archive">{c.archive}</Link>
      </div>
      <StoryOffline />
      {publish.data ? (
        <Card>
          <Toast>{c.published}</Toast>
          <Link href={'/stories/view/' + publish.data.id}>{c.open}</Link>
          <Button
            onClick={() => {
              publish.reset();
              form.reset();
              selectFile();
              setRecipients([]);
              setExclusions([]);
              setDrawing([]);
              requestId.current = undefined;
              uploaded.current = undefined;
            }}
          >
            {c.create}
          </Button>
        </Card>
      ) : (
        <form
          onSubmit={form.handleSubmit((details) => {
            if (!bad) publish.mutate(details);
          })}
        >
          <Card>
            <div className="story-fields">
              <label>
                {c.text}
                <textarea maxLength={500} dir="auto" {...form.register('text')} />
              </label>
              <label>
                {c.background}
                <select {...form.register('background')}>
                  {storyBackground.options.map((color) => (
                    <option key={color} value={color}>
                      {c[color]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {c.media}
                <Input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime"
                  disabled={publish.isPending}
                  onChange={(event) => selectFile(event.currentTarget.files?.[0])}
                />
              </label>
              {file && !video && !bad && (
                <label>
                  {c.crop}
                  <input
                    type="range"
                    min={100}
                    max={250}
                    value={zoom}
                    onChange={(event) => setZoom(Number(event.currentTarget.value))}
                  />
                </label>
              )}
              {file && video && !bad && (
                <div className="story-fields">
                  <label>
                    {c.start}
                    <Input
                      type="number"
                      min={0}
                      max={600}
                      step={0.25}
                      {...form.register('start', { valueAsNumber: true })}
                    />
                  </label>
                  <label>
                    {c.duration}
                    <Input
                      type="number"
                      min={0.25}
                      max={30}
                      step={0.25}
                      {...form.register('duration', { valueAsNumber: true })}
                    />
                  </label>
                </div>
              )}
              <StickerFields form={form} kind={kind} />
              {kind === 'drawing' && <StoryDrawingCanvas drawing={drawing} edit={setDrawing} />}
            </div>
          </Card>
          <Card>
            <div className="story-fields">
              <label>
                {c.audience}
                <select {...form.register('audience')}>
                  {storyAudience.options.map((value) => (
                    <option key={value} value={value}>
                      {c[value]}
                    </option>
                  ))}
                </select>
              </label>
              <AudienceFields
                audience={audience}
                recipients={recipients}
                setRecipients={setRecipients}
                exclusions={exclusions}
                setExclusions={setExclusions}
              />
            </div>
          </Card>
          <Button type="button" onClick={() => setPreview(!preview)} aria-expanded={preview}>
            {c.preview}
          </Button>
          <div className="story-canvas" data-background={background} hidden={!preview && !file}>
            {file &&
              !bad &&
              (video ? (
                <video src={videoUrl || undefined} controls playsInline aria-label={c.preview} />
              ) : (
                <StoryPhoto file={file} zoom={zoom} canvas={canvas} onError={() => setBad(true)} />
              ))}
            <div dir="auto">{text}</div>
            {kind === 'drawing' ? (
              <StoryDrawingCanvas drawing={drawing} />
            ) : (
              kind !== 'none' &&
              kind !== 'room' && <bdi>{kind === 'emoji' ? emoji : stickerValue}</bdi>
            )}
          </div>
          <p>{c.capture}</p>
          {bad && <p role="alert">{c.invalid}</p>}
          {error && (
            <ErrorState
              label={c.retry}
              retry={() => void form.handleSubmit((details) => publish.mutate(details))()}
            >
              {error.message === 'RATE_LIMITED'
                ? c.limited
                : error.message === 'REVIEW_REQUIRED'
                  ? c.review
                  : error.name === 'ZodError' || error.message === 'INVALID_INPUT'
                    ? c.invalid
                    : c.failure}
            </ErrorState>
          )}
          <Button disabled={publish.isPending || bad} type="submit">
            {publish.isPending ? c.processing : c.publish}
          </Button>
        </form>
      )}
    </section>
  );
}

function StickerFields({
  form,
  kind,
}: {
  form: ReturnType<typeof useForm<Fields>>;
  kind: Fields['kind'];
}) {
  const c = useStoryCopy();
  return (
    <fieldset className="story-fields">
      <legend>{c.sticker}</legend>
      <select
        aria-label={c.sticker}
        {...form.register('kind', { onChange: () => form.setValue('stickerValue', '') })}
      >
        {(
          ['none', 'emoji', 'poll', 'question', 'game', 'room', 'achievement', 'drawing'] as const
        ).map((value) => (
          <option key={value} value={value}>
            {c[value]}
          </option>
        ))}
      </select>
      {kind === 'emoji' && (
        <select aria-label={c.emoji} {...form.register('emoji')}>
          {emojis.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      )}
      {(kind === 'game' || kind === 'room') && <StickerTarget kind={kind} form={form} />}
      {(kind === 'poll' || kind === 'question' || kind === 'achievement') && (
        <label>
          {c.stickerText}
          <Input dir="auto" maxLength={160} {...form.register('stickerValue')} />
        </label>
      )}
      {kind === 'poll' && (
        <>
          <label>
            {c.optionOne}
            <Input dir="auto" maxLength={70} {...form.register('first')} />
          </label>
          <label>
            {c.optionTwo}
            <Input dir="auto" maxLength={70} {...form.register('second')} />
          </label>
        </>
      )}
    </fieldset>
  );
}

function StickerTarget({
  kind,
  form,
}: {
  kind: 'game' | 'room';
  form: ReturnType<typeof useForm<Fields>>;
}) {
  const c = useStoryCopy();
  const locale = useContext(LocaleContext);
  const copy = gameCopy[locale];
  const list = useQuery({
    queryKey: ['stories', 'sticker-targets'],
    queryFn: stories.stickerTargets,
  });
  const game = (slug: string) => {
    const title = Object.hasOwn(copy, slug) ? copy[slug as keyof typeof copy] : undefined;
    return typeof title === 'string' ? title : slug;
  };
  const stamp = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });
  const options =
    kind === 'game'
      ? list.data?.games.map((slug) => ({ value: slug, label: game(slug) }))
      : list.data?.rooms.map(({ id, slug, createdAt }) => ({
          value: id,
          label: game(slug) + ' · ' + stamp.format(new Date(createdAt)),
        }));
  return (
    <StoryState loading={list.isPending} error={list.error} retry={() => void list.refetch()}>
      {options?.length ? (
        <label>
          {c[kind]}
          <select {...form.register('stickerValue')}>
            <option value="">{c.choice}</option>
            {options.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p>{c.noTargets}</p>
      )}
    </StoryState>
  );
}

const toggleId = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
function AudienceFields({
  audience,
  recipients,
  setRecipients,
  exclusions,
  setExclusions,
}: {
  audience: Fields['audience'];
  recipients: string[];
  setRecipients: (ids: string[]) => void;
  exclusions: string[];
  setExclusions: (ids: string[]) => void;
}) {
  const c = useStoryCopy();
  const cache = useQueryClient();
  const friends = useInfiniteQuery({
    queryKey: ['stories', 'friends'],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => social.friends(pageParam),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const close = useQuery({
    queryKey: ['stories', 'close'],
    queryFn: stories.closeFriends,
    enabled: audience === 'CLOSE_FRIENDS',
  });
  const mark = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      stories.setCloseFriend(id, enabled),
    onSuccess: () => cache.invalidateQueries({ queryKey: ['stories', 'close'] }),
  });
  const people =
    friends.data?.pages.flatMap((page) =>
      page.items.flatMap((item) =>
        item.peer ? [{ id: item.userId, name: item.peer.displayName }] : [],
      ),
    ) ?? [];
  return (
    <StoryState
      loading={friends.isPending}
      error={friends.error}
      retry={() => void friends.refetch()}
    >
      <fieldset className="story-audience">
        <legend>{c.exclude}</legend>
        {people.map(({ id, name }) => (
          <label key={id}>
            <input
              type="checkbox"
              checked={exclusions.includes(id)}
              onChange={() => setExclusions(toggleId(exclusions, id))}
            />
            <bdi>{name}</bdi>
          </label>
        ))}
      </fieldset>
      {audience === 'CUSTOM' && (
        <fieldset className="story-audience">
          <legend>{c.CUSTOM}</legend>
          {people.map(({ id, name }) => (
            <label key={id}>
              <input
                type="checkbox"
                checked={recipients.includes(id)}
                onChange={() => setRecipients(toggleId(recipients, id))}
              />
              <bdi>{name}</bdi>
            </label>
          ))}
        </fieldset>
      )}
      {audience === 'CLOSE_FRIENDS' && (
        <StoryState
          loading={close.isPending}
          error={close.error}
          retry={() => void close.refetch()}
        >
          <fieldset className="story-audience">
            <legend>{c.closeFriends}</legend>
            {people.map(({ id, name }) => (
              <label key={id}>
                <input
                  type="checkbox"
                  disabled={mark.isPending}
                  checked={!!close.data?.includes(id)}
                  onChange={(event) => mark.mutate({ id, enabled: event.currentTarget.checked })}
                />
                <bdi>{name}</bdi>
              </label>
            ))}
          </fieldset>
          {mark.error && <p role="alert">{c.failure}</p>}
        </StoryState>
      )}
      {!people.length && <p>{c.empty}</p>}
      {friends.hasNextPage && (
        <MoreStories busy={friends.isFetchingNextPage} more={() => void friends.fetchNextPage()} />
      )}
    </StoryState>
  );
}

function cropPhoto(canvas: HTMLCanvasElement | null) {
  if (!canvas?.dataset.ready) throw Error('INVALID_INPUT');
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (image) => (image ? resolve(image) : reject(Error('INVALID_INPUT'))),
      'image/webp',
      0.9,
    );
  });
}

async function upload(blob: Blob, trim?: { startMs: number; durationMs: number }) {
  const ticket = await stories.reserve(blob.size, trim);
  const response = await fetch(ticket.url, {
    method: 'PUT',
    headers: await uploadHeaders(ticket.url),
    redirect: 'error',
    body: blob,
  });
  if (!response.ok) throw Error('UPLOAD');
  let status = await profiles.complete(ticket.id);
  for (
    let attempt = 0;
    attempt < 90 && ['UPLOADED', 'PROCESSING'].includes(status.state);
    attempt++
  ) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    status = await profiles.status(ticket.id);
  }
  if (status.state !== 'READY') throw Error(status.state);
  return ticket.id;
}
