'use client';

import { useContext, type ReactNode } from 'react';
import { Button, ErrorState, Skeleton } from '@lamma/ui';
import { storyCopy } from '@lamma/localization';
import { LocaleContext } from '../shell';
import { useOnline } from '../messaging/common';
import './stories.css';

export const useStoryCopy = () => storyCopy[useContext(LocaleContext)];

export function StoryState({
  loading,
  error,
  retry,
  children,
}: {
  loading: boolean;
  error: Error | null;
  retry: () => void;
  children: ReactNode;
}) {
  const copy = useStoryCopy();
  if (loading) return <Skeleton label={copy.loading} />;
  if (error)
    return (
      <ErrorState label={copy.retry} retry={retry}>
        {['DENIED', 'NOT_FOUND'].includes(error.message) ? copy.denied : copy.failure}
      </ErrorState>
    );
  return children;
}

export function StoryOffline() {
  const copy = useStoryCopy();
  return useOnline() ? null : <p role="status">{copy.offline}</p>;
}

export function MoreStories({ more, busy = false }: { more: () => void; busy?: boolean }) {
  const copy = useStoryCopy();
  return (
    <Button disabled={busy} onClick={more}>
      {copy.loadMore}
    </Button>
  );
}
