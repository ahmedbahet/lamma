'use client';
import { useState, useContext, useRef } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Button, Card, Input } from '@lamma/ui';
import { games, authRequest } from '@lamma/api-client';
import { gameCopy, load } from '@lamma/localization';
import { LocaleContext } from '../shell';
import { uuid } from './play';
export function Share({ id }: { id: string }) {
  const locale = useContext(LocaleContext),
    c = gameCopy[locale],
    { t } = load(locale),
    router = useRouter();
  const [link, setLink] = useState(''),
    [feedback, setFeedback] = useState('');
  const keys = useRef({ rematch: '', challenge: '' });
  const session = useQuery({
    queryKey: ['games', 'session', id],
    queryFn: async () => (await authRequest('bootstrap', {})).authenticated,
  });
  const replay = useMutation({
    mutationFn: (kind: 'challenge' | 'rematch') =>
      games.replay(id, { kind, requestId: (keys.current[kind] ||= uuid()) }),
    onSuccess: (room, kind) => {
      if (room.code) sessionStorage.setItem(room.roomId, room.code);
      if (kind === 'rematch') router.push('/game-room/' + room.roomId);
      else setLink(location.origin + '/join/' + room.code);
    },
  });
  async function share(copy: boolean) {
    try {
      if (!copy && navigator.share) {
        await navigator.share({ title: c.challenge, text: c.play, url: link });
        setFeedback(c.shared);
      } else {
        await navigator.clipboard.writeText(link);
        setFeedback(c.copied);
      }
      if (replay.data) void games.shared(replay.data.roomId).catch(() => {});
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setFeedback(t('error'));
    }
  }
  return (
    <Card>
      {session.data && (
        <>
          <Button disabled={replay.isPending} onClick={() => replay.mutate('rematch')}>
            {c.again}
          </Button>
          {!link ? (
            <Button disabled={replay.isPending} onClick={() => replay.mutate('challenge')}>
              {c.challenge}
            </Button>
          ) : (
            <>
              <Input readOnly aria-label={c.open} value={link} onFocus={(e) => e.target.select()} />
              <div className="row">
                <Button onClick={() => void share(false)}>{c.share}</Button>
                <button onClick={() => void share(true)}>{c.copy}</button>
              </div>
              <button onClick={() => router.push('/game-room/' + replay.data!.roomId)}>
                {c.enter}
              </button>
            </>
          )}
        </>
      )}
      {session.error && <button onClick={() => void session.refetch()}>{t('retry')}</button>}
      {replay.error && (
        <p role="alert">
          {t('error')}{' '}
          <button onClick={() => replay.mutate(replay.variables!)}>{t('retry')}</button>
        </p>
      )}
      <a href={'/game-card/' + locale + '.png'} download="lamma.png">
        {c.download}
      </a>
      <p role="status">{feedback}</p>
    </Card>
  );
}
