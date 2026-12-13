'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { liveCopy } from '@lamma/localization';
import { Button, Card, Skeleton } from '@lamma/ui';
import { LocaleContext } from '../shell';
import { useOnline } from '../messaging/common';
import './live.css';

export const useLiveCopy = () => liveCopy[useContext(LocaleContext)];
const LiveFeatures = createContext({ calls: false, voice_rooms: false });
export const useLiveFeatures = () => useContext(LiveFeatures);

export function LiveFeaturesProvider({
  flags,
  children,
}: {
  flags: { calls: boolean; voice_rooms: boolean };
  children: ReactNode;
}) {
  return <LiveFeatures.Provider value={flags}>{children}</LiveFeatures.Provider>;
}

export function LiveState({
  loading,
  error,
  retry,
  children,
}: {
  loading?: boolean;
  error?: Error | null;
  retry?: () => void;
  children?: ReactNode;
}) {
  const c = useLiveCopy();
  const online = useOnline();
  if (loading)
    return (
      <Card aria-label={c.loading} aria-busy="true">
        <Skeleton label={c.loading} />
      </Card>
    );
  const denied = error && ['DENIED', 'NOT_FOUND'].includes(error.message);
  return (
    <>
      {!online && <p role="status">{c.offline}</p>}
      {error ? (
        <Card>
          <p role="alert">{denied ? c.denied : c.failure}</p>
          {!denied && retry && (
            <Button type="button" onClick={retry} disabled={!online}>
              {c.retry}
            </Button>
          )}
        </Card>
      ) : (
        children
      )}
    </>
  );
}

export function LiveFeedback({ error, saved }: { error?: unknown; saved?: boolean }) {
  const c = useLiveCopy();
  if (error)
    return (
      <p role="alert">
        {error instanceof Error && ['DENIED', 'NOT_FOUND'].includes(error.message)
          ? c.denied
          : c.failure}
      </p>
    );
  return saved ? <p role="status">{c.saved}</p> : null;
}
