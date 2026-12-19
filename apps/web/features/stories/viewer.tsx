'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useContext, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { profiles, stories } from '@lamma/api-client';
import { storyEmoji, storyReasons, type StoryAction, type StoryCard } from '@lamma/validation';
import { Button, ErrorState, Input, Toast } from '@lamma/ui';
import { StoryDrawingCanvas } from './drawing';
import { clientId } from '../messaging/common';
import { StoryProvider, StoryOffline, StoryState, useStoryCopy } from './common';
import { ShellPreferences } from '../shell';

export function StoryViewer({ id }: { id: string }) {
  return (
    <StoryProvider>
      <Viewer id={id} />
    </StoryProvider>
  );
}

function Viewer({ id }: { id: string }) {
  const c = useStoryCopy();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const story = useQuery({ queryKey: ['stories', 'view', id], queryFn: () => stories.get(id) });
  const sequence = useQuery({
    queryKey: ['stories', 'sequence', id],
    queryFn: () => stories.sequence(id),
    enabled: !!story.data,
  });
  const deadline =
    story.data && Date.parse(story.data.isOwner ? story.data.deleteAt : story.data.expiresAt);
  const refetch = story.refetch;
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  useEffect(() => {
    if (!deadline) return;
    const wait = deadline - Date.now();
    if (wait <= 0) return;
    const timer = setTimeout(() => void refetch(), Math.min(wait, 2147483647));
    return () => clearTimeout(timer);
  }, [deadline, refetch]);
  const exit = () => router.replace('/home');
  const album = sequence.data ?? [id];
  const current = album.indexOf(id);
  const prev = current > 0 ? album[current - 1] : undefined;
  const next = current >= 0 ? album[current + 1] : undefined;
  return (
    <dialog
      ref={dialog}
      className="story-dialog"
      aria-label={c.open}
      onCancel={(event) => {
        event.preventDefault();
        exit();
      }}
    >
      <div className="stories">
        <div className="story-actions">
          <Button onClick={exit}>{c.close}</Button>
          {story.data && <bdi>{story.data.owner.displayName}</bdi>}
        </div>
        <StoryOffline />
        <StoryState loading={story.isPending} error={story.error} retry={() => void refetch()}>
          {story.data && (
            <Playback
              card={story.data}
              previous={prev}
              next={next}
              refresh={() => void refetch()}
            />
          )}
        </StoryState>
        {sequence.error && (
          <ErrorState label={c.retry} retry={() => void sequence.refetch()}>
            {c.failure}
          </ErrorState>
        )}
      </div>
    </dialog>
  );
}

function Playback({
  card,
  previous,
  next,
  refresh,
}: {
  card: StoryCard;
  previous?: string;
  next?: string;
  refresh: () => void;
}) {
  const c = useStoryCopy();
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const swipeStart = useRef<number | undefined>(undefined);
  const logged = useRef(false);
  const dataSaver = useContext(ShellPreferences)?.dataSaver ?? false;
  const [paused, setPaused] = useState(() => dataSaver && card.media?.variant === 'video');
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(7500);
  const [mediaFailed, setMediaFailed] = useState(false);
  const active = Date.parse(card.expiresAt) > Date.now();
  const isVideo = card.media?.variant === 'video';
  const link = useQuery({
    queryKey: ['stories', 'link', card.media?.id, card.media?.variant],
    enabled: !!card.media,
    queryFn: () => profiles.link(card.media!.id, card.media!.variant),
  });
  const remove = useMutation({
    mutationFn: () => stories.remove(card.id),
    onSuccess: () => router.replace('/stories/archive'),
  });
  const ready = !card.media || !!link.data;
  useEffect(() => {
    if (logged.current || !ready || card.isOwner) return;
    logged.current = true;
    void stories.action(card.id, { op: 'view' }).catch(() => {
      logged.current = false;
    });
  }, [card.id, card.isOwner, ready]);
  useEffect(() => {
    if (isVideo || paused || !ready || !active) return;
    const clock = setInterval(() => setElapsed((time) => time + 100), 100);
    return () => clearInterval(clock);
  }, [paused, ready, active, isVideo]);
  useEffect(() => {
    if (!isVideo && !paused && elapsed >= duration) setPaused(true);
  }, [elapsed, paused, duration, isVideo]);
  function step(id?: string) {
    if (id) router.replace('/stories/view/' + id);
  }
  function toggle() {
    if (paused) {
      if (elapsed >= duration) {
        setElapsed(0);
        if (video.current) video.current.currentTime = 0;
      }
      if (video.current) void video.current.play().catch(() => {});
    } else video.current?.pause();
    setPaused(!paused);
  }
  return (
    <>
      <progress aria-label={c.progress} max={duration} value={Math.min(duration, elapsed)} />
      <div
        className="story-canvas story-playback"
        data-background={card.background}
        onPointerDown={(event) => {
          swipeStart.current = event.clientX;
        }}
        onPointerCancel={() => {
          swipeStart.current = undefined;
        }}
        onPointerUp={(event) => {
          const origin = swipeStart.current;
          swipeStart.current = undefined;
          if (origin === undefined || Math.abs(event.clientX - origin) < 45) return;
          const delta =
            (event.clientX - origin) * (document.documentElement.dir === 'rtl' ? -1 : 1);
          step(delta < 0 ? next : previous);
        }}
      >
        {card.media && (
          <StoryState loading={link.isPending} error={link.error} retry={() => void link.refetch()}>
            {mediaFailed && (
              <ErrorState
                label={c.retry}
                retry={() => {
                  setMediaFailed(false);
                  void link.refetch();
                }}
              >
                {c.failure}
              </ErrorState>
            )}
            {link.data &&
              !mediaFailed &&
              (card.media.variant === 'video' ? (
                <video
                  ref={video}
                  src={link.data.url}
                  aria-label={c.media}
                  autoPlay={!dataSaver}
                  preload={dataSaver ? 'none' : undefined}
                  muted
                  playsInline
                  controls
                  onTimeUpdate={(event) => setElapsed(event.currentTarget.currentTime * 1000)}
                  onPlay={() => setPaused(false)}
                  onPause={() => setPaused(true)}
                  onEnded={() => setPaused(true)}
                  onLoadedMetadata={(event) => {
                    const seconds = event.currentTarget.duration;
                    if (Number.isFinite(seconds)) setDuration(Math.max(1000, seconds * 1000));
                  }}
                  onError={() => setMediaFailed(true)}
                />
              ) : (
                <Image
                  alt={c.media}
                  src={link.data.url}
                  width={480}
                  height={640}
                  unoptimized
                  onError={() => setMediaFailed(true)}
                />
              ))}
          </StoryState>
        )}
        <div dir="auto">{card.text}</div>
        {card.sticker?.kind === 'drawing' && <StoryDrawingCanvas drawing={card.sticker.lines} />}
        {card.sticker?.kind === 'emoji' && <span>{card.sticker.emoji}</span>}
        {(card.sticker?.kind === 'question' || card.sticker?.kind === 'achievement') && (
          <bdi>{card.sticker.text}</bdi>
        )}
        {card.sticker?.kind === 'game' && (
          <Link href={'/games/' + card.sticker.slug}>{c.game}</Link>
        )}
      </div>
      <div className="story-actions">
        <Button disabled={!previous} onClick={() => step(previous)}>
          {c.previous}
        </Button>
        <Button onClick={toggle}>{paused ? c.resume : c.pause}</Button>
        <Button disabled={!next} onClick={() => step(next)}>
          {c.next}
        </Button>
        {card.isOwner && (
          <>
            <Link href={'/stories/' + card.id + '/insights'}>{c.insights}</Link>
            <Button
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm(c.remove)) remove.mutate();
              }}
            >
              {c.remove}
            </Button>
          </>
        )}
      </div>
      {remove.error && (
        <ErrorState label={c.retry} retry={() => remove.mutate()}>
          {c.failure}
        </ErrorState>
      )}
      {card.isOwner && card.poll && <p dir="auto">{card.poll.question}</p>}
      {!card.isOwner && <ViewerActions card={card} refresh={refresh} />}
    </>
  );
}

function ViewerActions({ card, refresh }: { card: StoryCard; refresh: () => void }) {
  const c = useStoryCopy();
  const router = useRouter();
  const { register, handleSubmit, reset, setFocus } = useForm<{ text: string }>({
    defaultValues: { text: '' },
  });
  const { register: reportField, handleSubmit: reportSubmit } = useForm<{
    reason: (typeof storyReasons.options)[number];
  }>({ defaultValues: { reason: 'spam' } });
  const action = useMutation({
    mutationFn: (input: StoryAction) => stories.action(card.id, input),
    onSuccess: (result, input) => {
      if (input.op === 'reply') reset();
      if (input.op === 'vote') refresh();
      if (result.roomId) router.push('/game-room/' + result.roomId);
      if (input.op === 'mute') router.replace('/home');
    },
  });
  return (
    <div className="story-fields">
      {card.poll && (
        <fieldset className="story-actions">
          <legend dir="auto">{card.poll.question}</legend>
          {card.poll.options.map((option, index) => (
            <Button
              key={index}
              disabled={action.isPending || card.voted !== null}
              aria-pressed={card.voted === index}
              onClick={() => action.mutate({ op: 'vote', choice: index })}
            >
              <bdi>{option}</bdi>
            </Button>
          ))}
        </fieldset>
      )}
      {card.sticker?.kind === 'room' && (
        <Button disabled={action.isPending} onClick={() => action.mutate({ op: 'join' })}>
          {c.room}
        </Button>
      )}
      {card.sticker?.kind === 'question' && (
        <Button onClick={() => setFocus('text')}>{c.answerQuestion}</Button>
      )}
      {card.sticker?.kind === 'achievement' && (
        <Button
          disabled={action.isPending}
          onClick={() => action.mutate({ op: 'react', emoji: '👏' })}
        >
          {c.congratulate}
        </Button>
      )}
      <fieldset className="story-actions">
        <legend>{c.react}</legend>
        {storyEmoji.options.map((emoji) => (
          <Button
            key={emoji}
            disabled={action.isPending}
            aria-label={c.react + ' ' + emoji}
            onClick={() => action.mutate({ op: 'react', emoji })}
          >
            {emoji}
          </Button>
        ))}
      </fieldset>
      <form
        onSubmit={handleSubmit(({ text }) =>
          action.mutate({ op: 'reply', text, clientId: clientId() }),
        )}
      >
        <label>
          {c.reply}
          <Input dir="auto" maxLength={500} required {...register('text', { required: true })} />
        </label>
        <Button type="submit" disabled={action.isPending}>
          {c.send}
        </Button>
      </form>
      <details>
        <summary>{c.report}</summary>
        <form onSubmit={reportSubmit(({ reason }) => action.mutate({ op: 'report', reason }))}>
          <label>
            {c.reason}
            <select {...reportField('reason')}>
              {storyReasons.options.map((reason) => (
                <option key={reason} value={reason}>
                  {c[reason]}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" disabled={action.isPending}>
            {c.report}
          </Button>
        </form>
      </details>
      <Button disabled={action.isPending} onClick={() => action.mutate({ op: 'mute' })}>
        {c.mute}
      </Button>
      {action.error && (
        <ErrorState
          label={c.retry}
          retry={() => {
            if (action.variables) action.mutate(action.variables);
          }}
        >
          {['NOT_FOUND', 'DENIED'].includes(action.error.message) ? c.denied : c.failure}
        </ErrorState>
      )}
      {action.isSuccess && <Toast>{action.variables?.op === 'reply' ? c.sent : c.saved}</Toast>}
      {action.data?.chatId && <Link href={'/chats/' + action.data.chatId}>{c.openChat}</Link>}
    </div>
  );
}
