'use client';
import { useContext, useState, useRef, useEffect } from 'react';
import { useGameSocket } from '../realtime/provider';
import { gameDelivery, joinCode } from '@lamma/validation';
import { useQuery, useMutation, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Brain, Users, ArrowUpRight, Trophy } from 'lucide-react';
import { authRequest, games } from '@lamma/api-client';
import { competitionCopy, gameCopy, load } from '@lamma/localization';
import { Card, Button, Input, Skeleton } from '@lamma/ui';
import type { RoomIntent } from '@lamma/validation';
import { LocaleContext } from '../shell';
import { Share } from './share';
import { GameInviteInChat } from '../messaging/game-invite';
import { refreshLobby } from './lobby-refresh';
import { QuickPlay } from './quick-play';
import { Play, uuid } from './play';
import { SimilaritySummary } from './similarity';
import './games.css';
const slugs = [
  'egyptian-trivia',
  'who-knows-me',
  'egyptian-movies',
  'football-quiz',
  'guess-emoji',
  'finish-the-phrase',
  'riddles',
  'bluff-master',
  'truth-or-dare',
  'would-you-rather',
  'most-likely-to',
  'compatibility',
  'xo',
  'four-in-a-row',
  'memory-match',
  'word-challenge',
  'egyptian-challenge',
  'draw-and-guess',
  'secret-impostor',
  'quick-reflex',
] as const;
const playlistGames = [
  'egyptian-trivia',
  'guess-emoji',
  'riddles',
  'would-you-rather',
  'word-challenge',
] as const;
const choose = (slug?: string) => slugs.find((s) => s === slug) ?? slugs[0];
const playerLimits: Record<string, { min: number; max: number }> = {
  'bluff-master': { min: 3, max: 10 },
  'truth-or-dare': { min: 2, max: 10 },
  'would-you-rather': { min: 2, max: 20 },
  'most-likely-to': { min: 3, max: 15 },
  compatibility: { min: 2, max: 2 },
  xo: { min: 2, max: 2 },
  'four-in-a-row': { min: 2, max: 2 },
  'memory-match': { min: 2, max: 4 },
  'egyptian-challenge': { min: 2, max: 10 },
  'draw-and-guess': { min: 3, max: 10 },
  'secret-impostor': { min: 4, max: 12 },
  'quick-reflex': { min: 2, max: 6 },
};
const limits = (slug: string) => playerLimits[slug] ?? { min: 2, max: 8 };
function description(c: (typeof gameCopy)['en'], slug: string) {
  if (['xo', 'four-in-a-row', 'memory-match', 'word-challenge', 'quick-reflex'].includes(slug))
    return c.skillGame;
  if (slug === 'egyptian-challenge') return c.challengeGame;
  if (slug === 'draw-and-guess') return c.drawingGame;
  if (slug === 'secret-impostor') return c.impostorGame;
  if (slug === 'compatibility') return c.compatibilityGame;
  if (slug === 'most-likely-to') return c.likelyGame;
  if (slug === 'would-you-rather') return c.ratherGame;
  if (slug === 'truth-or-dare') return c.truthGame;
  if (slug === 'bluff-master') return c.bluffGame;
  if (slug === slugs[0]) return c.trivia;
  if (slug === slugs[1]) return c.friends;
  return c.questionGame;
}
function useCopy() {
  const locale = useContext(LocaleContext);
  return { c: gameCopy[locale], locale, ...load(locale) };
}
function Failure({ error, retry }: { error: Error; retry: () => void }) {
  const { t } = useCopy();
  return (
    <Card>
      <p role="alert">
        {['DENIED', 'NOT_FOUND'].includes(error.message) ? t('denied') : t('error')}
      </p>
      <Button onClick={retry}>{t('retry')}</Button>
    </Card>
  );
}
function JoinWithCode() {
  const { c } = useCopy();
  const router = useRouter();
  const { register, handleSubmit, setError, formState } = useForm({ defaultValues: { code: '' } });
  const invalid = Boolean(formState.errors.code);
  return (
    <Card>
      <h2>{c.joinByCode}</h2>
      <form
        noValidate
        onSubmit={handleSubmit(({ code }) => {
          const parsed = joinCode.safeParse(code.trim());
          if (!parsed.success) {
            setError('code', { type: 'validate' }, { shouldFocus: true });
            return;
          }
          router.push('/join/' + parsed.data);
        })}
      >
        <label>
          {c.code}
          <Input
            dir="ltr"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            required
            aria-invalid={invalid}
            aria-describedby={invalid ? 'invalid-join-code' : undefined}
            {...register('code')}
          />
        </label>
        {invalid && (
          <p id="invalid-join-code" role="alert">
            {c.invalidCode}
          </p>
        )}
        <Button type="submit">{c.join}</Button>
      </form>
    </Card>
  );
}

function GameHighlights() {
  const { c, t } = useCopy();
  const popular = useQuery({
    queryKey: ['games', 'popular'],
    queryFn: games.popular,
    staleTime: 60000,
    retry: false,
  });
  const session = useQuery({
    queryKey: ['games', 'session'],
    queryFn: async () => (await authRequest('bootstrap', {})).authenticated,
    retry: false,
  });
  const recent = useQuery({
    queryKey: ['games', 'history', 'recent'],
    queryFn: () => games.history(),
    enabled: session.data === true,
    retry: false,
  });
  const ranked = slugs
    .filter((slug) => popular.data?.slugs.includes(slug))
    .sort((a, b) => popular.data!.slugs.indexOf(a) - popular.data!.slugs.indexOf(b));
  const featured = ['egyptian-trivia', 'secret-impostor', 'draw-and-guess'] as const;
  return (
    <>
      <Card>
        <h2>{popular.isPending || popular.isError || ranked.length ? c.popular : c.featured}</h2>
        {popular.isError ? (
          <Failure error={popular.error} retry={() => void popular.refetch()} />
        ) : popular.isPending ? (
          <Skeleton label={t('loading')} />
        ) : (
          <ul>
            {(ranked.length ? ranked : featured).map((slug) => (
              <li key={slug}>
                <Link className="button" href={'/games/' + slug}>
                  {c[slug]}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <h2>{c.recent}</h2>
        {session.isError ? (
          <Failure error={session.error} retry={() => void session.refetch()} />
        ) : session.isPending ? (
          <Skeleton label={t('loading')} />
        ) : !session.data ? (
          <Link href="/login">{c.recentSignIn}</Link>
        ) : recent.isError ? (
          <Failure error={recent.error} retry={() => void recent.refetch()} />
        ) : recent.isPending ? (
          <Skeleton label={t('loading')} />
        ) : recent.data.items.length ? (
          <ul>
            {recent.data.items.slice(0, 4).map((match) => (
              <li key={match.id}>
                <Link className="button" href={'/results/' + match.id}>
                  {c[choose(match.slug)]}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p>{t('empty')}</p>
        )}
      </Card>
    </>
  );
}

export function Center({ slug }: { slug?: string }) {
  const { c, t, locale } = useCopy();
  const number = new Intl.NumberFormat(locale === 'ar-EG' ? 'ar-EG-u-nu-arab' : 'en');
  return (
    <section className="party">
      <div className="hero">
        <h1>{slug ? c[choose(slug)] : t('games')}</h1>
        <p>{c.intro}</p>
      </div>
      {!slug && (
        <>
          <QuickPlay copy={c} />
          <JoinWithCode />
          <GameHighlights />
          <h2>{c.library}</h2>
        </>
      )}
      {slugs
        .filter((s) => !slug || slug === s)
        .map((s) => {
          const Icon = s === slugs[0] ? Brain : Users;
          return (
            <Link key={s} className="card" href={slug ? '/games/create?game=' + s : '/games/' + s}>
              <div className="row highlight">
                <Icon size={32} />
                <span>
                  {number.format(limits(s).min)}
                  {limits(s).min !== limits(s).max && 'â€“' + number.format(limits(s).max)}{' '}
                  {c.playerPlural}
                </span>
                <ArrowUpRight />
              </div>
              <h2>{c[s]}</h2>
              <p>{description(c, s)}</p>
              <span className="button">{slug ? c.create : c.play}</span>
            </Link>
          );
        })}
      {!slug && (
        <>
          <div className="row">
            <Link href="/games/create">{c.create}</Link>
            <Link href="/battles">{competitionCopy[locale].battles}</Link>
            <Link href="/games/history">
              <Trophy />
              {c.history}
            </Link>
          </div>
          <p>
            {c.ranked} â€” {t('soon')}
          </p>
        </>
      )}
    </section>
  );
}
export function Create({ slug }: { slug?: string }) {
  const { c, locale } = useCopy(),
    router = useRouter();
  const [game, setGame] = useState(choose(slug)),
    [playlist, setPlaylist] = useState<Array<(typeof playlistGames)[number]>>([
      'guess-emoji',
      'riddles',
    ]),
    [rounds, setRounds] = useState(4),
    [difficulty, setDifficulty] = useState('easy'),
    [impostorRule, setImpostorRule] = useState<'elimination' | 'lastGuess'>('elimination'),
    [accuracy, setAccuracy] = useState(false),
    [category, setCategory] = useState(''),
    request = useRef('');
  const create = useMutation({
    mutationFn: () =>
      games.create({
        slug: game,
        requestId: (request.current ||= uuid()),
        version: '1',
        kind: 'PRIVATE_CASUAL',
        settings: {
          rounds:
            game === 'egyptian-challenge'
              ? rounds
              : game === slugs[0]
                ? 10
                : [
                      'xo',
                      'four-in-a-row',
                      'memory-match',
                      'word-challenge',
                      'quick-reflex',
                      'secret-impostor',
                    ].includes(game)
                  ? 1
                  : 2,
          timerMs: ['xo', 'four-in-a-row', 'memory-match'].includes(game)
            ? 180000
            : ['word-challenge', 'draw-and-guess', 'egyptian-challenge'].includes(game)
              ? 60000
              : 15000,
          limit: limits(game).max,
          ...(game === 'bluff-master' && { contentLocale: locale }),
          categories:
            game === 'egyptian-challenge'
              ? playlist
              : ['egyptian-movies', 'truth-or-dare'].includes(game) && category
                ? [category]
                : [],
          difficulty: game === 'egyptian-challenge' ? difficulty : 'easy',
          chat: false,
          spectators: false,
          accuracyOnly: accuracy,
          ...(game === 'secret-impostor' && { impostorRule }),
        },
      }),
    onSuccess: (r) => {
      if (r.code) sessionStorage.setItem(r.roomId, r.code);
      router.push('/game-room/' + r.roomId);
    },
  });
  return (
    <section className="party">
      <h1>{c.create}</h1>
      <Card>
        <label>
          {c.private}
          <select
            className="input"
            value={game}
            onChange={(e) => {
              setGame(choose(e.currentTarget.value));
              setCategory('');
            }}
          >
            {slugs.map((s) => (
              <option key={s} value={s}>
                {c[s]}
              </option>
            ))}
          </select>
        </label>
        <p>{description(c, game)}</p>
        {['egyptian-movies', 'truth-or-dare'].includes(game) && (
          <label>
            {c.category}
            <select
              className="input"
              value={category}
              onChange={(event) => setCategory(event.currentTarget.value)}
            >
              <option value="">{c.allCategories}</option>
              {game === 'egyptian-movies' ? (
                <>
                  <option value="actors">{c.actors}</option>
                  <option value="periods">{c.periods}</option>
                </>
              ) : (
                <>
                  <option value="light">{c.lightPrompts}</option>
                  <option value="creative">{c.creativePrompts}</option>
                </>
              )}
            </select>
          </label>
        )}
        {game === 'egyptian-challenge' && (
          <>
            <fieldset>
              <legend>{c.challengePlaylist}</legend>
              {playlistGames.map((slug) => (
                <label key={slug}>
                  <input
                    type="checkbox"
                    checked={playlist.includes(slug)}
                    onChange={(e) =>
                      setPlaylist(
                        e.target.checked
                          ? [...playlist, slug]
                          : playlist.filter((game) => game !== slug),
                      )
                    }
                  />
                  {c[slug]}
                </label>
              ))}
            </fieldset>
            <label>
              {c.challengeRounds}
              <select
                className="input"
                value={rounds}
                onChange={(e) => setRounds(Number(e.target.value))}
              >
                {Array.from({ length: 10 }, (_, i) => i + 1).map((count) => (
                  <option value={count} key={count} disabled={count < playlist.length}>
                    {count}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {c.challengeDifficulty}
              <select
                className="input"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
              >
                <option value="easy">{c.challengeEasy}</option>
                <option value="medium">{c.challengeMedium}</option>
                <option value="hard">{c.challengeHard}</option>
              </select>
            </label>
          </>
        )}
        {game === 'secret-impostor' && (
          <label>
            {c.impostorRule}
            <select
              className="input"
              value={impostorRule}
              onChange={(e) =>
                setImpostorRule(e.target.value === 'lastGuess' ? 'lastGuess' : 'elimination')
              }
            >
              <option value="elimination">{c.elimination}</option>
              <option value="lastGuess">{c.lastGuess}</option>
            </select>
          </label>
        )}
        {game === slugs[0] && (
          <label>
            <input
              type="checkbox"
              checked={accuracy}
              onChange={(e) => setAccuracy(e.target.checked)}
            />
            {c.accuracy}
          </label>
        )}
        <Button
          disabled={
            create.isPending ||
            (game === 'egyptian-challenge' && (!playlist.length || rounds < playlist.length))
          }
          onClick={() => create.mutate()}
        >
          {c.create}
        </Button>
        {create.error && <Failure error={create.error} retry={() => create.mutate()} />}
      </Card>
    </section>
  );
}
export function Lobby({ id }: { id: string }) {
  const { c, t, locale } = useCopy(),
    [code, setCode] = useState(''),
    [copied, setCopied] = useState(false);
  const q = useQuery({
    queryKey: ['games', 'room', id],
    queryFn: async () => {
      const r = await games.room(id);
      setCode(sessionStorage.getItem(id) ?? '');
      return r;
    },
    refetchInterval: (q) => (q.state.data?.matchId ? false : 1600),
    refetchIntervalInBackground: true,
    retry: false,
  });
  const socket = useGameSocket(),
    client = useQueryClient();
  useEffect(() => {
    if (!socket) return;
    const listen = (name: string, raw: unknown) => {
      const parsed = gameDelivery.safeParse(raw);
      if (
        parsed.success &&
        parsed.data.eventType === name &&
        parsed.data.aggregateId === id &&
        parsed.data.payload.scope === 'room'
      )
        void refreshLobby(client, id, parsed.data.payload.room);
    };
    socket.onAny(listen);
    return () => {
      socket.offAny(listen);
    };
  }, [socket, id, client]);
  const change = useMutation({
    mutationFn: (a: RoomIntent) => games.room(id, a),
    onSuccess: (r) => {
      if (r.code) {
        sessionStorage.setItem(id, r.code);
        setCode(r.code);
        setCopied(false);
      }
      void refreshLobby(client, id, r);
    },
  });
  if (q.error) return <Failure error={q.error} retry={() => void q.refetch()} />;
  const r = q.data;
  if (!r) return <Skeleton label={t('loading')} />;
  const me = r.members.find((m) => m.id === r.memberId)!;
  const competitive = competitionCopy[locale];
  return (
    <section className="party">
      <h1>{c[choose(r.slug)]}</h1>
      {r.battle && <Card>
        <h2>{competitive.mode[r.battle.mode]}</h2>
        {r.battle.standings.map((standing, i) => (
          <div className="row" key={standing.memberId}>
            <span>{competitive.player} {i + 1} {standing.memberId === me.id && c.you}
              {standing.side !== null && ' · ' + competitive.side + ' ' + (standing.side + 1)}
            </span>
            {standing.rating !== null && <span>
              {competitive.rating} {standing.rating} {standing.provisional && ' · ' + competitive.provisional}
              {standing.streak > 0 && ' · ' + competitive.streak + ' ' + standing.streak}
            </span>}
          </div>
        ))}
      </Card>}
      {r.matchId ? (
        <Play room={r} />
      ) : (
        <>
          <Card>
            <div className="row">
              <h2>{r.kind === 'BATTLE' ? competitionCopy[locale].battles : c.private}</h2>
              <strong>
                {r.members.length} / {r.settings.limit}
              </strong>
            </div>
            {r.members.map((m, i) => (
              <div className="row" key={m.id}>
                <span>
                  <bdi>{m.nickname ?? c.player + ' ' + (i + 1)}</bdi> {m.id === me.id && c.you}{' '}
                  {m.host && c.host}
                </span>
                <strong className={m.ready ? 'highlight' : ''}>
                  {m.ready ? c.ready : c.unready}
                </strong>
              </div>
            ))}
            <Button
              disabled={change.isPending}
              onClick={() => change.mutate({ op: 'ready', ready: !me.ready })}
            >
              {me.ready ? c.unready : c.ready}
            </Button>
            {me.host && (
              <Button
                disabled={
                  change.isPending ||
                  r.members.length < limits(r.slug).min ||
                  (r.kind === 'BATTLE' && r.members.length !== r.settings.limit) ||
                  r.members.some((m) => !m.ready)
                }
                onClick={() => change.mutate({ op: 'start' })}
              >
                {c.start}
              </Button>
            )}
          </Card>
          {me.host && r.kind !== 'BATTLE' && (
            <Card>
              {code && (
                <>
                  <Input aria-label={c.code} readOnly value={code} />
                  <Button
                    onClick={async () => {
                      await navigator.clipboard.writeText(location.origin + '/join/' + code);
                      setCopied(true);
                    }}
                  >
                    {copied ? c.copied : c.copy}
                  </Button>
                </>
              )}
              <button onClick={() => change.mutate({ op: 'invite' })}>{c.invite}</button>
              {r.kind === 'PRIVATE_CASUAL' && <GameInviteInChat roomId={r.roomId} />}
            </Card>
          )}
          {change.error && (
            <Failure error={change.error} retry={() => change.mutate(change.variables!)} />
          )}
        </>
      )}
    </section>
  );
}
export function Results({ id }: { id: string }) {
  const { c, t, locale } = useCopy();
  const q = useQuery({
    queryKey: ['games', 'results', id],
    queryFn: () => games.results(id),
    retry: false,
  });
  if (q.error) return <Failure error={q.error} retry={() => void q.refetch()} />;
  if (!q.data) return <Skeleton label={t('loading')} />;
  const ranking = Object.entries(q.data.scores)
    .map(([id, score], i) => ({ id, score, i }))
    .sort((a, b) => b.score - a.score);
  return (
    <section className="party">
      <div className="hero">
        <Trophy />
        <h1>{c.results}</h1>
      </div>
      {q.data.compatibility ? (
        <Card>
          {q.data.compatibility.summary ? (
            <SimilaritySummary
              summary={q.data.compatibility.summary}
              shareAllowed={q.data.compatibility.shareAllowed}
            />
          ) : (
            <p>{c.compatibilityIncomplete}</p>
          )}
        </Card>
      ) : q.data.polls ? (
        q.data.polls.map((poll, index) => (
          <Card key={index}>
            <h2>{locale === 'en' ? poll.en : poll.ar}</h2>
            {poll.options.map((option) => (
              <div className="row" key={option.id}>
                <bdi>
                  {option.seat
                    ? c.player + ' ' + option.seat
                    : locale === 'en'
                      ? option.en
                      : option.ar}
                </bdi>
                <strong>
                  {c.votes} {option.votes}
                </strong>
              </div>
            ))}
          </Card>
        ))
      ) : !q.data.unscored ? (
        <Card>
          {ranking.map(({ id, score, i }, rank) => (
            <div key={id} className="row">
              <span>
                {rank + 1} Â· {c.player} {i + 1}
              </span>
              <strong>
                {score} {c.points}
              </strong>
            </div>
          ))}
        </Card>
      ) : null}
      {!q.data.compatibility && <Share id={id} />}
      <Link href="/games">{t('games')}</Link>
    </section>
  );
}
export function History() {
  const { c, t } = useCopy();
  const q = useInfiniteQuery({
    queryKey: ['games', 'history'],
    queryFn: ({ pageParam }) => games.history(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor,
    retry: false,
  });
  return (
    <section className="party">
      <h1>{c.history}</h1>
      {q.error ? (
        <Failure error={q.error} retry={() => void q.refetch()} />
      ) : !q.data ? (
        <Skeleton label={t('loading')} />
      ) : !q.data.pages[0]?.items.length ? (
        <p>{t('empty')}</p>
      ) : (
        q.data.pages.flatMap((p) =>
          p.items.map((m) => (
            <Link key={m.id} className="card" href={'/results/' + m.id}>
              {c[choose(m.slug)]} Â· {m.date.slice(0, 10)} Â· {m.score} {c.points}
            </Link>
          )),
        )
      )}
      {q.hasNextPage && <Button onClick={() => void q.fetchNextPage()}>{c.more}</Button>}
    </section>
  );
}
