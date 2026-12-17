import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { games } from '@lamma/api-client';
import { quickPlayGames, rankedGames, type MatchmakingCreate } from '@lamma/validation';
import { gameCopy } from '@lamma/localization';
import { Button, Card } from '@lamma/ui';
import { uuid } from './play';

const storageKey = 'lamma.quickPlayTicket';

export function QuickPlay({
  copy: c, ranked = false, title,
}: { copy: (typeof gameCopy)['en']; ranked?: boolean; title?: string }) {
  const key = ranked ? storageKey + '.ranked' : storageKey;
  const gameOptions = ranked ? rankedGames : quickPlayGames;
  const [slug, setSlug] = useState<MatchmakingCreate['slug']>('xo');
  const [region, setRegion] = useState<MatchmakingCreate['region']>('eg');
  const [id, setId] = useState('');
  const request = useRef('');
  useEffect(() => {
    setId(sessionStorage.getItem(key) ?? '');
  }, [key]);

  const ticket = useQuery({
    queryKey: ['games', 'matchmaking', key, id],
    queryFn: () => games.ticket(id),
    enabled: Boolean(id),
    refetchInterval: (q) => (q.state.data?.status === 'WAITING' ? 1500 : false),
    retry: false,
  });
  const create = useMutation({
    mutationFn: () => games.quickPlay({ requestId: (request.current ||= uuid()), slug, region, ...(ranked && { ranked: true as const }) }),
    onSuccess: (data) => {
      sessionStorage.setItem(key, data.id);
      setId(data.id);
      request.current = '';
    },
  });
  const cancel = useMutation({
    mutationFn: () => games.cancelTicket(id),
    onSuccess: () => {
      void ticket.refetch();
    },
  });
  const status = ticket.data?.status;
  const searching = status === 'WAITING';
  const busy = create.isPending || cancel.isPending || (Boolean(id) && ticket.isPending);
  const close = () => {
    sessionStorage.removeItem(key);
    setId('');
    create.reset();
    cancel.reset();
  };

  return (
    <Card>
      <h2>{title ?? c.quickPlay}</h2>
      {!id && (
        <>
          <label>
            {c.quickPlayGame}
            <select
              className="input"
              value={slug}
              disabled={busy}
              onChange={(e) => {
                request.current = '';
                setSlug(e.target.value as MatchmakingCreate['slug']);
              }}
            >
              {gameOptions.map((game) => (
                <option key={game} value={game}>
                  {c[game]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {c.quickPlayRegion}
            <select
              className="input"
              value={region}
              disabled={busy}
              onChange={(e) => {
                request.current = '';
                setRegion(e.target.value as MatchmakingCreate['region']);
              }}
            >
              <option value="eg">{c.quickPlayEg}</option>
              <option value="mena">{c.quickPlayMena}</option>
            </select>
          </label>
          <Button disabled={busy} onClick={() => create.mutate()}>
            {c.quickPlaySearch}
          </Button>
        </>
      )}
      {busy && <p role="status">{c.loading}</p>}
      {create.error && <p role="alert">{c.quickPlayError}</p>}
      {ticket.error && (
        <div role="alert">
          <p>{c.quickPlayError}</p>
          <Button onClick={() => void ticket.refetch()}>{c.quickPlayRetry}</Button>
          <Button onClick={close}>{c.quickPlayReset}</Button>
        </div>
      )}
      {searching && (
        <>
          <p role="status">{c.quickPlayWaiting}</p>
          <Button disabled={busy} onClick={() => cancel.mutate()}>
            {c.quickPlayCancel}
          </Button>
        </>
      )}
      {cancel.error && <p role="alert">{c.quickPlayError}</p>}
      {status === 'MATCHED' && ticket.data?.roomId && (
        <p role="status">
          <Link href={'/game-room/' + ticket.data.roomId}>{c.quickPlayMatched}</Link>
        </p>
      )}
      {status === 'EXPIRED' && (
        <div role="status">
          <p>{c.quickPlayExpired}</p>
          <Link href={'/games/create?game=' + ticket.data?.slug}>{c.create}</Link>
        </div>
      )}
      {status && status !== 'WAITING' && <Button onClick={close}>{c.quickPlayReset}</Button>}
    </Card>
  );
}
