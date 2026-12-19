'use client';

import { useContext, useState } from 'react';
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { chats } from '@lamma/api-client';
import { chatCopy, load, settingsCopy } from '@lamma/localization';
import { Button, EmptyState, ErrorState, Skeleton, Toast } from '@lamma/ui';
import { LocaleContext } from '../shell';
import { useOnline } from '../messaging/common';

export function MessageControls() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  return <QueryClientProvider client={client}><Receipts /></QueryClientProvider>;
}

function Receipts() {
  const locale = useContext(LocaleContext);
  const c = chatCopy[locale];
  const settings = settingsCopy[locale];
  const { t } = load(locale);
  const client = useQueryClient();
  const online = useOnline();
  const [cursor, setCursor] = useState<string>();
  const [archived, setArchived] = useState(false);
  const query = useQuery({
    queryKey: ['settings', 'receipts', archived, cursor],
    queryFn: () => chats.list({ cursor, archived: archived ? 'true' : 'false' }),
  });
  const save = useMutation({
    mutationFn: ({ id, shareReads }: { id: string; shareReads: boolean }) => chats.preferences(id, { shareReads }),
    onSuccess: async () => { await client.invalidateQueries({ queryKey: ['settings', 'receipts'] }); },
  });

  return <section>
    <h2>{settings.messageReceipts}</h2>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={archived} onChange={(event) => {
        setCursor(undefined);
        setArchived(event.target.checked);
      }} />
      {c.archived}
    </label>
    {query.isPending && <Skeleton label={t('loading')} />}
    {query.error && <ErrorState label={t('retry')} retry={() => void query.refetch()}>
      {query.error.message === 'DENIED' ? t('denied') : t('error')}
    </ErrorState>}
    {query.data?.items.length === 0 && <EmptyState>{c.emptyChats}</EmptyState>}
    {query.data?.items.map((chat) => <label className="flex min-h-11 items-center gap-2" key={chat.id}>
      <input type="checkbox" checked={chat.shareReads} disabled={!online || save.isPending || !!chat.request}
        onChange={(event) => save.mutate({ id: chat.id, shareReads: event.target.checked })} />
      <span>{c.shareReads} <bdi>{chat.title || chat.peer?.name || c.genericPerson}</bdi></span>
    </label>)}
    {query.data?.nextCursor && <Button disabled={!online || save.isPending}
      onClick={() => setCursor(query.data!.nextCursor!)}>{settings.moreChats}</Button>}
    {save.error && <ErrorState label={t('retry')} retry={() => {
      if (online && save.variables) save.mutate(save.variables);
    }}>{t('error')}</ErrorState>}
    {save.isSuccess && <Toast>{t('p.saved')}</Toast>}
  </section>;
}
