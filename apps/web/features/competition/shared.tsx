'use client';

import { useContext, type ReactNode } from 'react';
import Link from 'next/link';
import { competitionCopy } from '@lamma/localization';
import { EmptyState, ErrorState, Skeleton, Toast } from '@lamma/ui';
import { LocaleContext } from '../shell';
import './competition.css';

export function useCompetition() {
  const locale = useContext(LocaleContext);
  return {
    locale, c: competitionCopy[locale],
    date: (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)),
  };
}

export function CompetitionPage({ title, route, children }: { title: string; route: string; children: ReactNode }) {
  const { c } = useCompetition();
  const links = [
    ['/battles', c.battles], ['/battles/ranked', c.ranked], ['/leaderboards', c.boards],
    ['/tournaments', c.tournaments], ['/teams', c.teams], ['/seasons', c.seasons],
  ];
  return <section className="competition-page">
    <h1>{title}</h1>
    <nav className="competition-nav" aria-label={c.battles}>
      {links.map(([href, label]) => <Link key={href} className="button" href={href!}
        aria-current={route === href ? 'page' : undefined}>{label}</Link>)}
    </nav>
    {children}
  </section>;
}

function failure(error: Error, c: ReturnType<typeof useCompetition>['c']) {
  if (['DENIED', 'NOT_FOUND'].includes(error.message)) return c.denied;
  if (['INVALID_INPUT', 'CONFLICT'].includes(error.message) || error.name === 'ZodError') return c.invalid;
  return c.error;
}

export function ReadState({ query, empty, children }: {
  query: { isPending: boolean; error: Error | null; refetch: () => unknown };
  empty?: boolean;
  children?: ReactNode;
}) {
  const { c } = useCompetition();
  if (query.isPending) return <Skeleton label={c.loading} />;
  if (query.error)
    return <ErrorState label={c.retry} retry={() => void query.refetch()}>{failure(query.error, c)}</ErrorState>;
  if (empty) return <EmptyState>{c.empty}</EmptyState>;
  return <>{children}</>;
}

export function MutationState({ mutation }: {
  mutation: { isSuccess: boolean; isPending: boolean; error: Error | null };
}) {
  const { c } = useCompetition();
  if (mutation.isPending) return <p role="status">{c.loading}</p>;
  if (mutation.error) return <p role="alert">{failure(mutation.error, c)}</p>;
  if (mutation.isSuccess) return <Toast>{c.saved}</Toast>;
  return null;
}

export function Options({ labels }: { labels: Record<string, string> }) {
  return Object.entries(labels).map(([id, name]) => <option key={id} value={id}>{name}</option>);
}
