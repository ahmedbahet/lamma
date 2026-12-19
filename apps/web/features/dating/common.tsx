'use client';

import { useContext, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, EmptyState, Skeleton } from '@lamma/ui';
import { datingCopy, datingLabels, datingRegions, load } from '@lamma/localization';
import { LocaleContext } from '../shell';
import { useOnline } from '../messaging/common';
import './dating.css';

export function useDatingCopy() {
  const locale = useContext(LocaleContext);
  return {
    locale,
    c: datingCopy[locale],
    labels: datingLabels[locale],
    t: load(locale).t,
    region: (key: keyof typeof datingRegions) => datingRegions[key][locale === 'en' ? 0 : 1],
    number: (value: number) => new Intl.NumberFormat(locale).format(value),
  };
}

export const datingRoute = (section: string) => '/dating/' + section;

export function useDatingAction<T, V>(run: (data: V) => Promise<T>, done?: (value: T) => void) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess(value) {
      done?.(value);
      void cache.invalidateQueries({ queryKey: ['dating'] });
    },
  });
}

type ReadState = { isPending: boolean; error: Error | null; refetch: () => unknown };
export function DatingRead({
  query,
  empty,
  children,
}: {
  query: ReadState;
  empty?: string;
  children?: ReactNode;
}) {
  const { t, c } = useDatingCopy();
  const online = useOnline();
  if (query.isPending)
    return (
      <Card aria-busy="true">
        <Skeleton label={t('loading')} />
      </Card>
    );
  if (query.error) {
    if (['DENIED', 'NOT_FOUND'].includes(query.error.message))
      return (
        <Card>
          <p role="alert">{t('denied')}</p>
        </Card>
      );
    return (
      <Card>
        <p role="alert">{t('error')}</p>
        <Button disabled={!online} onClick={() => void query.refetch()}>
          {c.retry}
        </Button>
      </Card>
    );
  }
  if (empty) return <EmptyState>{empty}</EmptyState>;
  return children;
}

export function DatingFeedback({
  pending,
  error,
  saved,
  retry,
}: {
  pending?: boolean;
  error?: Error | null;
  saved?: boolean;
  retry?: () => void;
}) {
  const { t, c } = useDatingCopy();
  const online = useOnline();
  if (pending) return <p role="status">{t('loading')}</p>;
  if (error) {
    const denied = ['DENIED', 'NOT_FOUND'].includes(error.message);
    const invalid =
      ['INVALID_INPUT', 'CONFLICT', 'IDEMPOTENCY_CONFLICT'].includes(error.message) ||
      error.name === 'ZodError';
    return (
      <div>
        <p role="alert">
          {denied
            ? t('denied')
            : invalid
              ? c.invalid
              : error.message === 'RATE_LIMITED'
                ? c.limited
                : t('error')}
        </p>
        {!denied && !invalid && retry && (
          <Button className="dating-secondary" disabled={!online} onClick={retry}>
            {c.retry}
          </Button>
        )}
      </div>
    );
  }
  return saved ? <p role="status">{c.saved}</p> : null;
}
