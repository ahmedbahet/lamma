'use client';

import { useContext, useState } from 'react';
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { interactionPreferences } from '@lamma/api-client';
import { load, settingsCopy } from '@lamma/localization';
import { ErrorState, Skeleton, Toast } from '@lamma/ui';
import { interactionSettingsPatch, type InteractionSettings } from '@lamma/validation';
import { LocaleContext } from '../shell';
import { useOnline } from '../messaging/common';

const controls = {
  friends: { key: 'friendRequests', label: 'friendRequestPolicy', values: ['ANYONE', 'MUTUAL_FRIENDS', 'NONE'] },
  messages: { key: 'messageRequests', label: 'messageRequestPolicy', values: ['ANYONE', 'FRIENDS'] },
  calls: { key: 'incomingCalls', label: 'incomingCallPolicy', values: ['ANYONE', 'FRIENDS', 'NONE'] },
  rooms: { key: 'roomInvitations', label: 'invitationPolicy', values: ['ANYONE', 'FRIENDS', 'NONE'] },
} as const;
type Screen = keyof typeof controls;
const key = ['settings', 'interaction-preferences'];

export function InteractionControls({ screen }: { screen: Screen }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  return <QueryClientProvider client={client}><Controls screen={screen} /></QueryClientProvider>;
}

function Controls({ screen }: { screen: Screen }) {
  const locale = useContext(LocaleContext);
  const c = settingsCopy[locale];
  const { t } = load(locale);
  const online = useOnline();
  const client = useQueryClient();
  const control = controls[screen];
  const query = useQuery({ queryKey: key, queryFn: interactionPreferences.get });
  const save = useMutation({
    mutationFn: interactionPreferences.update,
    onSuccess: (data) => client.setQueryData<InteractionSettings>(key, data),
  });
  if (query.isPending) return <Skeleton label={t('loading')} />;
  if (query.error || !query.data) return <ErrorState label={t('retry')} retry={() => void query.refetch()}>
    {query.error?.message === 'DENIED' ? t('denied') : t('error')}
  </ErrorState>;
  const disabled = !online || save.isPending;
  return <div>
    <label className="flex min-h-11 flex-wrap items-center gap-2">{c[control.label]}
      <select className="min-h-11" disabled={disabled} value={query.data[control.key]} onChange={(event) => {
        const parsed = interactionSettingsPatch.safeParse({ [control.key]: event.target.value });
        if (parsed.success) save.mutate(parsed.data);
      }}>
        {control.values.map((value) => <option value={value} key={value}>{c[value]}</option>)}
      </select>
    </label>
    {screen === 'messages' && <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" disabled={disabled} checked={query.data.shareReadReceipts}
        onChange={(event) => save.mutate({ shareReadReceipts: event.target.checked })} />
      {c.shareReadReceipts}
    </label>}
    {save.error && <ErrorState label={t('retry')} retry={() => {
      if (online && save.variables) save.mutate(save.variables);
    }}>{t('error')}</ErrorState>}
    {save.isSuccess && <Toast>{t('p.saved')}</Toast>}
  </div>;
}
