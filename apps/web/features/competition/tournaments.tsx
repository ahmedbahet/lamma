'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { competition } from '@lamma/api-client';
import { gameCopy } from '@lamma/localization';
import { Button, Card, Input } from '@lamma/ui';
import { rankedGames, type TournamentAction, type TournamentCreate } from '@lamma/validation';
import { uuid } from '../games/play';
import { CompetitionPage, MutationState, Options, ReadState, useCompetition } from './shared';

type Draft = Omit<TournamentCreate, 'requestId' | 'reward'> & { reward: TournamentCreate['reward'] | '' };

function localInputTime(minutes: number) {
  const date = new Date(Date.now() + minutes * 60000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function TournamentsScreen() {
  const { c, locale, date } = useCompetition();
  const router = useRouter();
  const [show, setShow] = useState(false);
  const list = useQuery({ queryKey: ['competition', 'tournaments'], queryFn: competition.tournaments });
  const form = useForm<Draft>({ defaultValues: {
    capacity: 8, title: '', slug: 'xo', format: 'SINGLE', seeding: 'RATING', tieBreak: 'SEED',
    reward: '', minRating: 0, matchWindow: 30,
    opensAt: localInputTime(0), closesAt: localInputTime(60), startsAt: localInputTime(90),
  } });
  const create = useMutation({ mutationFn: competition.createTournament, onSuccess: (event) => router.push('/tournaments/' + event.id) });
  return <CompetitionPage title={c.tournaments} route="/tournaments">
    <div><Button aria-expanded={show} onClick={() => setShow(!show)}>{c.createTournament}</Button></div>
    {show && <Card>
      <form className="competition-form" onSubmit={form.handleSubmit((draft) => {
        const { opensAt, closesAt, startsAt, reward, ...options } = draft;
        create.mutate({
          ...options, requestId: uuid(), reward: reward || undefined,
          opensAt: new Date(opensAt).toISOString(), closesAt: new Date(closesAt).toISOString(),
          startsAt: new Date(startsAt).toISOString(),
        });
      })}>
        <label>{c.title}<Input required maxLength={72} {...form.register('title')} /></label>
        <div className="competition-grid">
          <label>{c.game}<select className="input" {...form.register('slug')}>
            {rankedGames.map((game) => <option key={game} value={game}>{gameCopy[locale][game]}</option>)}
          </select></label>
          <label>{c.format}<select className="input" {...form.register('format')}><Options labels={c.formats} /></select></label>
          <label>{c.capacity}<Input required type="number" min={2} max={32} {...form.register('capacity', { valueAsNumber: true })} /></label>
          <label>{c.minRating}<Input required type="number" min={0} max={5000} {...form.register('minRating', { valueAsNumber: true })} /></label>
          <label>{c.seeding}<select className="input" {...form.register('seeding')}><Options labels={c.seedOptions} /></select></label>
          <label>{c.tieBreak}<select className="input" {...form.register('tieBreak')}><Options labels={c.drawOptions} /></select></label>
          <label>{c.reward}<select className="input" {...form.register('reward')}>
            <option value="">{c.none}</option><option value="BADGE">{c.badge}</option><option value="TITLE">{c.titleReward}</option>
          </select></label>
          <label>{c.opens}<Input required type="datetime-local" {...form.register('opensAt')} /></label>
          <label>{c.closes}<Input required type="datetime-local" {...form.register('closesAt')} /></label>
          <label>{c.start}<Input required type="datetime-local" {...form.register('startsAt')} /></label>
          <label>{c.window}<Input required type="number" min={5} max={1440} {...form.register('matchWindow', { valueAsNumber: true })} /></label>
        </div>
        <Button type="submit" disabled={create.isPending}>{c.createTournament}</Button>
      </form>
      <MutationState mutation={create} />
    </Card>}
    <ReadState query={list} empty={!list.data?.items.length}>
      <div className="competition-grid">
        {list.data?.items.map((event) => <Card key={event.id}>
          <h2><Link href={'/tournaments/' + event.id}><bdi>{event.title}</bdi></Link></h2>
          <p>{c.formats[event.format]} · {c.status[event.status]}</p>
          <p>{date(event.startsAt)} · <bdi>{event.registered} / {event.capacity}</bdi></p>
        </Card>)}
      </div>
    </ReadState>
  </CompetitionPage>;
}

const organizer = {
  DRAFT: ['publish', 'cancel'], PUBLISHED: ['open', 'cancel'], REGISTRATION_OPEN: ['close', 'cancel'],
  REGISTRATION_CLOSED: ['seed', 'cancel'], SEEDED: ['activate', 'cancel'],
  ACTIVE: [], COMPLETED: ['archive'], CANCELED: ['archive'], ARCHIVED: [],
} as const;

type DisputeDraft = { matchId: string; disputeId?: string; candidates?: { id: string; seed: number }[] };

export function TournamentScreen({ id }: { id: string }) {
  const { c, date, locale } = useCompetition();
  const [dispute, setDispute] = useState<DisputeDraft>();
  const query = useQuery({ queryKey: ['competition', 'tournament', id], queryFn: () => competition.tournament(id), refetchInterval: 5000 });
  const details = query.data;
  const form = useForm({ defaultValues: { winner: '', reason: '' } });
  const manage = useMutation({
    mutationFn: (input: TournamentAction) => competition.manageTournament(id, input),
    onSuccess: () => {
      setDispute(undefined);
      form.reset();
      void query.refetch();
    },
  });
  const selectDispute = (draft: DisputeDraft) => { form.reset(); setDispute(draft); };
  return <CompetitionPage title={details?.title ?? c.tournaments} route="/tournaments">
    <ReadState query={query}>
      {details && <>
        <Card>
          <h2>{c.status[details.status]}</h2>
          <p>{gameCopy[locale][details.slug]} · {c.formats[details.format]} · <bdi>{details.registered} / {details.capacity}</bdi></p>
          <p>{c.start} <time dateTime={details.startsAt}>{date(details.startsAt)}</time></p>
          <p>{c.opens} <time dateTime={details.opensAt}>{date(details.opensAt)}</time></p>
          <p>{c.closes} <time dateTime={details.closesAt}>{date(details.closesAt)}</time></p>
          {details.reward && <p>{c.reward} {details.reward === 'BADGE' ? c.badge : c.titleReward}</p>}
          {details.champion !== null && <p role="status">{c.champion} {details.champion}</p>}
          <div className="competition-controls">
            {details.owner && organizer[details.status].map((op) => <Button key={op} disabled={manage.isPending}
              onClick={() => manage.mutate({ op })}>{c.actions[op]}</Button>)}
            {details.status === 'REGISTRATION_OPEN' && <Button disabled={manage.isPending}
              onClick={() => manage.mutate({ op: details.entered ? 'withdraw' : 'register' })}>
              {c.actions[details.entered ? 'withdraw' : 'register']}
            </Button>}
          </div>
        </Card>
        <MutationState mutation={manage} />
        {dispute && <Card>
          <h2>{dispute.candidates ? c.review : c.report}</h2>
          <form className="competition-form" onSubmit={form.handleSubmit(({ reason, winner }) => {
            const base = { matchId: dispute.matchId, requestId: uuid(), reason };
            if (dispute.candidates) manage.mutate({ ...base, op: 'review', disputeId: dispute.disputeId, winnerId: winner || null });
            else manage.mutate({ ...base, op: 'dispute' });
          })}>
            {dispute.candidates && <label>{c.winner}<select className="input" {...form.register('winner')}>
              <option value="">{c.dismiss}</option>
              {dispute.candidates.map((entry) => <option key={entry.id} value={entry.id}>{c.seed} {entry.seed}</option>)}
            </select></label>}
            <label>{c.reason}<textarea dir="auto" className="input" required minLength={5} maxLength={500} {...form.register('reason')} /></label>
            <Button type="submit" disabled={manage.isPending}>{c.submit}</Button>
          </form>
        </Card>}
        <ReadState query={query} empty={!details.matches.length}>
          <div className="competition-grid">
            {details.matches.map((match) => <Card key={match.id}>
              <h2>{c.round} {match.round}{match.group !== null && ' · ' + c.group + ' ' + (match.group + 1)}</h2>
              <p>{c.seed} <bdi>{match.seedA} – {match.seedB}</bdi></p>
              <p>{c.outcome[match.outcome]}{match.winner !== null && ' · ' + c.seed + ' ' + match.winner}</p>
              <p>{c.time} <time dateTime={match.scheduledAt}>{date(match.scheduledAt)}</time></p>
              <p>{c.deadline} <time dateTime={match.dueAt}>{date(match.dueAt)}</time></p>
              <div className="competition-controls">
                {match.roomId && match.outcome !== 'FORFEIT' && <Link className="button" href={'/game-room/' + match.roomId}>{c.enter}</Link>}
                {match.outcome === 'PENDING' && match.mine && <>
                  {!match.roomId && <Button disabled={manage.isPending || Date.now() < Date.parse(match.scheduledAt)}
                    onClick={() => manage.mutate({ op: 'play', matchId: match.id })}>{c.actions.play}</Button>}
                  <Button disabled={manage.isPending} onClick={() => manage.mutate({ op: 'forfeit', matchId: match.id })}>{c.actions.forfeit}</Button>
                </>}
                {match.outcome === 'PENDING' && (match.mine || details.owner) && Date.now() >= Date.parse(match.dueAt) &&
                  <Button disabled={manage.isPending} onClick={() => manage.mutate({ op: 'noShow', matchId: match.id })}>{c.actions.noShow}</Button>}
                {match.outcome !== 'PENDING' && match.mine &&
                  <Button onClick={() => selectDispute({ matchId: match.id })}>{c.report}</Button>}
              </div>
              {details.disputes.filter((item) => match.id === item.matchId).map((item) => <div key={item.id}>
                <p>{c.disputeStatus[item.status]} · <bdi>{item.reason}</bdi></p>
                {details.owner && item.status === 'OPEN' && <Button onClick={() => selectDispute({
                  matchId: match.id, disputeId: item.id,
                  candidates: [{ id: match.entryA, seed: match.seedA }, { id: match.entryB, seed: match.seedB }],
                })}>{c.review}</Button>}
              </div>)}
            </Card>)}
          </div>
        </ReadState>
      </>}
    </ReadState>
  </CompetitionPage>;
}
