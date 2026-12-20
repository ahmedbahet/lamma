'use client';

import { useContext, useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { privacyRights } from '@lamma/api-client';
import { load, settingsCopy } from '@lamma/localization';
import { ErrorState, Skeleton } from '@lamma/ui';
import { requestAccountDeletion, requestDataExport } from '@lamma/validation';
import { useOnline } from '../messaging/common';
import { LocaleContext } from '../shell';

const exportKey = ['settings', 'privacy-rights', 'export'];

export function PrivacyControls({ canRequestDeletion }: { canRequestDeletion: boolean }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  const [deleted, setDeleted] = useState(false);
  const locale = useContext(LocaleContext);
  if (deleted) return <p role="status">{settingsCopy[locale].deletionReceived}</p>;
  return <QueryClientProvider client={client}>
    <ExportControls shared={canRequestDeletion} />
    {canRequestDeletion ? <DeletionControls onRequested={() => setDeleted(true)} />
      : <p>{settingsCopy[locale].deletionUnavailable}</p>}
  </QueryClientProvider>;
}

function ExportControls({ shared }: { shared: boolean }) {
  const locale = useContext(LocaleContext);
  const c = settingsCopy[locale];
  const { t } = load(locale);
  const online = useOnline();
  const form = useForm<{ password: string }>();
  const query = useQuery({
    queryKey: exportKey,
    queryFn: privacyRights.get,
    refetchInterval: (state) => state.state.data?.status === 'pending' && online ? 2500 : false,
  });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<{ url: string; expires: number }[]>([]);
  const snapshot = query.data?.snapshot;
  if (query.isPending && online) return <Skeleton label={t('loading')} />;
  return <section>
    <p>{shared ? c.sharedExport : c.exportScope}</p>
    {!online && <p role="status">{t('offline')}</p>}
    {query.isError && <ErrorState label={t('retry')} retry={() => void query.refetch()}>
      {query.error.message === 'DENIED' ? t('denied') : t('error')}
    </ErrorState>}
    {query.data?.status === 'pending' && <p role="status">{c.exportPending}</p>}
    {!!snapshot && <button className="min-h-11" type="button" disabled={!online || busy} onClick={async () => {
      setError(undefined);
      setBusy(true);
      setFiles([]);
      try {
        const current = shared ? await privacyRights.download() : null;
        if (current) setFiles([...current.messages, ...current.posts].flatMap(row => row.attachment ?? []));
        const url = URL.createObjectURL(new Blob([JSON.stringify(current ?? snapshot, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'lamma-account.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'UNAVAILABLE');
        await query.refetch();
      } finally {
        setBusy(false);
      }
    }}>{c.exportDownload}</button>}
    {snapshot && files.map((file, index) => <a key={index} className="block min-h-11"
      href={file.url} download>{c.exportAttachment} {index + 1}</a>)}
    {query.data === null && <form onSubmit={form.handleSubmit(async (values) => {
      const checked = requestDataExport.safeParse(values);
      if (!checked.success || !online) return;
      setError(undefined);
      try {
        await privacyRights.requestExport(checked.data.password);
        await query.refetch();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'UNAVAILABLE');
      } finally {
        form.reset();
      }
    })}>
      <label>{t('auth.password')} <input className="min-h-11" type="password" autoComplete="current-password"
        required maxLength={1024} {...form.register('password')} /></label>
      <button className="min-h-11" disabled={!online || form.formState.isSubmitting}>{c.exportRequest}</button>
    </form>}
    {error && <p role="alert">{error === 'DENIED' ? t('denied') : t('error')}</p>}
  </section>;
}

function DeletionControls({ onRequested }: { onRequested: () => void }) {
  const locale = useContext(LocaleContext);
  const c = settingsCopy[locale];
  const { t } = load(locale);
  const online = useOnline();
  const queryClient = useQueryClient();
  const form = useForm<{ password: string; confirmed: boolean }>();
  const [error, setError] = useState<string>();
  return <form onSubmit={form.handleSubmit(async (values) => {
    const checked = requestAccountDeletion.safeParse(values);
    if (!checked.success || !online) return;
    setError(undefined);
    try {
      await privacyRights.requestDeletion(checked.data.password);
      await queryClient.cancelQueries({ queryKey: exportKey });
      queryClient.removeQueries({ queryKey: exportKey });
      onRequested();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'UNAVAILABLE');
    } finally {
      form.reset();
    }
  })}>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" required {...form.register('confirmed')} />
      {c.deletionConfirm}
    </label>
    <label>{t('auth.password')} <input className="min-h-11" type="password" autoComplete="current-password"
      required maxLength={1024} {...form.register('password')} /></label>
    <button className="min-h-11" disabled={!online || form.formState.isSubmitting}>{c.deletionRequest}</button>
    {error && <p role="alert">{error === 'DENIED' ? t('denied') : t('error')}</p>}
  </form>;
}
