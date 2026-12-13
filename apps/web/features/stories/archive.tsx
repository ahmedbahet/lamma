'use client';

import Link from 'next/link';
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { stories } from '@lamma/api-client';
import { Button, Card, EmptyState, ErrorState, Toast } from '@lamma/ui';
import { MoreStories, StoryOffline, StoryProvider, StoryState, useStoryCopy } from './common';

export function StoryArchive() {
  return (
    <StoryProvider>
      <Archive />
    </StoryProvider>
  );
}

function Archive() {
  const c = useStoryCopy();
  const page = useInfiniteQuery({
    queryKey: ['stories', 'archive'],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => stories.archive(pageParam),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const remove = useMutation({
    mutationFn: stories.remove,
    onSuccess: () => page.refetch(),
  });
  const items = page.data?.pages.flatMap((row) => row.items) ?? [];
  return (
    <section className="stories">
      <h1>{c.archive}</h1>
      <StoryOffline />
      <StoryState loading={page.isPending} error={page.error} retry={() => void page.refetch()}>
        {!items.length && <EmptyState>{c.empty}</EmptyState>}
        <ul className="story-list">
          {items.map((item) => (
            <li key={item.id}>
              <Card>
                <p dir="auto">{item.text || item.poll?.question || c.open}</p>
                <div className="story-actions">
                  <Link href={'/stories/view/' + item.id}>{c.open}</Link>
                  <Link href={'/stories/' + item.id + '/insights'}>{c.insights}</Link>
                  <Button disabled={remove.isPending} onClick={() => remove.mutate(item.id)}>
                    {c.remove}
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
        {page.hasNextPage && (
          <MoreStories busy={page.isFetchingNextPage} more={() => void page.fetchNextPage()} />
        )}
      </StoryState>
      {remove.isSuccess && <Toast>{c.deleted}</Toast>}
      {remove.isError && (
        <ErrorState
          label={c.retry}
          retry={() => {
            if (remove.variables) remove.mutate(remove.variables);
          }}
        >
          {c.failure}
        </ErrorState>
      )}
    </section>
  );
}

export function StoryInsights({ id }: { id: string }) {
  return (
    <StoryProvider>
      <Insights id={id} />
    </StoryProvider>
  );
}

function Insights({ id }: { id: string }) {
  const c = useStoryCopy();
  const report = useQuery({
    queryKey: ['stories', 'insights', id],
    queryFn: () => stories.insights(id),
  });
  return (
    <section className="stories">
      <h1>{c.insights}</h1>
      <StoryOffline />
      <StoryState
        loading={report.isPending}
        error={report.error}
        retry={() => void report.refetch()}
      >
        {report.data && (
          <>
            <p>
              {c.views} <bdi>{report.data.views}</bdi>
            </p>
            {report.data.viewers.length === 0 && <EmptyState>{c.empty}</EmptyState>}
            {report.data.viewers.length > 0 && (
              <ul>
                {report.data.viewers.map((viewer, index) => (
                  <li key={index}>
                    <bdi>{viewer.displayName}</bdi>
                  </li>
                ))}
              </ul>
            )}
            {report.data.reactions.length > 0 && (
              <ul aria-label={c.react}>
                {report.data.reactions.map((reaction) => (
                  <li key={reaction.emoji}>
                    {reaction.emoji} <bdi>{reaction.count}</bdi>
                  </li>
                ))}
              </ul>
            )}
            {report.data.votes.length > 0 && (
              <ul aria-label={c.poll}>
                {report.data.votes.map((vote, index) => (
                  <li key={index}>
                    <bdi>
                      {vote.option} {vote.count}
                    </bdi>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </StoryState>
    </section>
  );
}
