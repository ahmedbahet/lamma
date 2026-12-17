'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import Link from 'next/link';
import { competition } from '@lamma/api-client';
import { gameCopy } from '@lamma/localization';
import { Button, Card, Input } from '@lamma/ui';
import { rankedGames, type BattleCreate, type TeamIntent } from '@lamma/validation';
import { QuickPlay } from '../games/quick-play';
import { uuid } from '../games/play';
import { CompetitionPage, MutationState, Options, ReadState, useCompetition } from './shared';

export function RankedScreen() {
  const { c, locale } = useCompetition();
  return <CompetitionPage title={c.ranked} route="/battles/ranked">
    <QuickPlay copy={gameCopy[locale]} ranked title={c.mode.RANKED} />
  </CompetitionPage>;
}

export function BattlesScreen() {
  const { c, date } = useCompetition();
  const form = useForm({ defaultValues: { mode: 'DUEL' as BattleCreate['mode'], opponent: '', teamId: '', opponentTeamId: '' } });
  const mode = useWatch({ control: form.control, name: 'mode' });
  const teamMode = mode === 'PAIRS' || mode === 'SQUAD';
  const list = useQuery({ queryKey: ['competition', 'battles'], queryFn: competition.battles, refetchInterval: 4000 });
  const teams = useQuery({ queryKey: ['competition', 'teams'], queryFn: competition.teams, enabled: teamMode });
  const create = useMutation({
    mutationFn: competition.challenge,
    onSuccess: () => void list.refetch(),
  });
  return <CompetitionPage title={c.battles} route="/battles">
    <Card>
      <h2>{c.createBattle}</h2>
      <form className="competition-form" onSubmit={form.handleSubmit((value) => {
        const requestId = uuid();
        if (value.mode === 'PAIRS' || value.mode === 'SQUAD')
          create.mutate({ requestId, mode: value.mode, teamId: value.teamId, opponentTeamId: value.opponentTeamId });
        else create.mutate({ requestId, mode: value.mode, opponent: value.opponent });
      })}>
        <label>{c.battles}<select className="input" {...form.register('mode')}>
          <Options labels={{ DUEL: c.mode.DUEL, PAIRS: c.mode.PAIRS, SQUAD: c.mode.SQUAD, FRIENDLY: c.mode.FRIENDLY, DAILY: c.mode.DAILY }} />
        </select></label>
        {teamMode ? <>
          <label>{c.yourTeam}<select className="input" required {...form.register('teamId')}>
            <option value="">{c.yourTeam}</option>
            {teams.data?.items.filter((team) => team.owner && team.accepted).map((team) =>
              <option key={team.id} value={team.id}>{team.name}</option>)}
          </select></label>
          <label>{c.opponentTeam}<Input required {...form.register('opponentTeamId')} /></label>
          <Link href="/teams">{c.teams}</Link>
        </> : <label>{c.opponent}<Input required minLength={3} maxLength={24} {...form.register('opponent')} /></label>}
        <Button type="submit" disabled={create.isPending}>{c.createBattle}</Button>
      </form>
      <MutationState mutation={create} />
      {create.data && <Link className="button" href={'/game-room/' + create.data.roomId}>{c.enter}</Link>}
    </Card>
    <ReadState query={list} empty={!list.data?.items.length}>
      <div className="competition-grid">
        {list.data?.items.map((item) => <Card key={item.roomId}>
          <h2>{c.mode[item.mode]}</h2>
          <p>{c.battleStatus[item.phase]} · {date(item.createdAt)}</p>
          {item.scores && <p><bdi>{item.scores.join(' – ')}</bdi></p>}
          <Link className="button" href={'/game-room/' + item.roomId}>{c.enter}</Link>
        </Card>)}
      </div>
    </ReadState>
  </CompetitionPage>;
}

export function TeamsScreen() {
  const { c } = useCompetition();
  const [copied, setCopied] = useState(false);
  const list = useQuery({ queryKey: ['competition', 'teams'], queryFn: competition.teams });
  const form = useForm({ defaultValues: { name: '', teamId: '', username: '' } });
  const manage = useMutation({
    mutationFn: competition.manageTeam,
    onSuccess: () => void list.refetch(),
  });
  function send(input: TeamIntent) { manage.mutate(input); }
  return <CompetitionPage title={c.teams} route="/teams">
    <Card><form className="competition-form" onSubmit={form.handleSubmit(({ name }) => send({ op: 'create', name, requestId: uuid() }))}>
      <label>{c.teamName}<Input required maxLength={48} {...form.register('name')} /></label>
      <Button type="submit" disabled={manage.isPending}>{c.makeTeam}</Button>
    </form></Card>
    {list.data?.items.some((item) => item.owner) && <Card><form className="competition-form"
      onSubmit={form.handleSubmit(({ teamId, username }) => send({ op: 'invite', teamId, username }))}>
      <label>{c.yourTeam}<select className="input" required {...form.register('teamId')}>
        <option value="">{c.yourTeam}</option>
        {list.data.items.filter((item) => item.owner).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <label>{c.opponent}<Input required minLength={3} maxLength={24} {...form.register('username')} /></label>
      <Button type="submit" disabled={manage.isPending}>{c.invite}</Button>
    </form></Card>}
    <MutationState mutation={manage} />
    {copied && <p role="status">{c.saved}</p>}
    <ReadState query={list} empty={!list.data?.items.length}>
      <div className="competition-grid">
        {list.data?.items.map((team) => <Card key={team.id}>
          <h2><bdi>{team.name}</bdi></h2>
          <p>{c.memberCount} {team.size}</p>
          <label>{c.teamId}<Input readOnly value={team.id} /></label>
          <div className="competition-controls">
            <Button onClick={() => void navigator.clipboard.writeText(team.id).then(() => setCopied(true)).catch(() => setCopied(false))}>{c.copy}</Button>
            {!team.accepted && <Button disabled={manage.isPending} onClick={() => send({ op: 'accept', teamId: team.id })}>{c.accept}</Button>}
            <Button disabled={manage.isPending} onClick={() => send({ op: 'leave', teamId: team.id })}>{team.owner ? c.remove : c.leave}</Button>
          </div>
        </Card>)}
      </div>
    </ReadState>
  </CompetitionPage>;
}

export function LeaderboardScreen() {
  const { c, locale, date } = useCompetition();
  const [slug, setSlug] = useState('xo');
  const [season, setSeason] = useState('');
  const [cursor, setCursor] = useState<string>();
  const seasons = useQuery({ queryKey: ['competition', 'seasons'], queryFn: competition.seasons });
  const board = useQuery({ queryKey: ['competition', 'leaderboard', slug, season, cursor],
    queryFn: () => competition.leaderboard(slug, season || undefined, cursor) });
  return <CompetitionPage title={c.boards} route="/leaderboards">
    <div className="competition-controls">
      <label>{c.game}<select className="input" value={slug} onChange={(event) => {
        setSlug(event.target.value); setCursor(undefined);
      }}>
        {rankedGames.map((game) => <option key={game} value={game}>{gameCopy[locale][game]}</option>)}
      </select></label>
      <label>{c.season}<select className="input" value={season} onChange={(event) => {
        setSeason(event.target.value); setCursor(undefined);
      }}>
        <option value="">{c.current}</option>
        {seasons.data?.items.map((item) => <option key={item.id} value={item.id}>{date(item.startsAt)}</option>)}
      </select></label>
    </div>
    <ReadState query={board} empty={!board.data?.items.length}>
      <Card><table className="competition-table">
        <thead><tr><th scope="col">{c.opponent}</th><th scope="col">{c.rating}</th><th scope="col">{c.games}</th></tr></thead>
        <tbody>{board.data?.items.map((item) => <tr key={item.username}>
          <td><Link href={'/u/' + encodeURIComponent(item.username)}><bdi>{item.username}</bdi></Link></td>
          <td>{item.rating} · {c.tiers[item.tier]}{item.provisional && <div>{c.provisional}</div>}</td>
          <td>{item.games}</td>
        </tr>)}</tbody>
      </table></Card>
    </ReadState>
    <div className="competition-controls">
      {cursor && <Button onClick={() => setCursor(undefined)}>{c.reset}</Button>}
      {board.data?.nextCursor && <Button onClick={() => setCursor(board.data?.nextCursor ?? undefined)}>{c.next}</Button>}
    </div>
  </CompetitionPage>;
}

export function SeasonsScreen() {
  const { c, date } = useCompetition();
  const seasons = useQuery({ queryKey: ['competition', 'seasons'], queryFn: competition.seasons });
  return <CompetitionPage title={c.seasons} route="/seasons">
    <ReadState query={seasons} empty={!seasons.data?.items.length}>
      <div className="competition-grid">
        {seasons.data?.items.map((item) => <Card key={item.id}>
          <h2>{c.season} <bdi>{item.number}</bdi></h2>
          <p><time dateTime={item.startsAt}>{date(item.startsAt)}</time> – <time dateTime={item.endsAt}>{date(item.endsAt)}</time></p>
          {Date.parse(item.startsAt) <= Date.now() && Date.now() < Date.parse(item.endsAt) && <p>{c.current}</p>}
        </Card>)}
      </div>
    </ReadState>
  </CompetitionPage>;
}
