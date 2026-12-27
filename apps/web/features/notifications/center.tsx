'use client';
import { useContext, useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Bell, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { notices } from '@lamma/api-client';
import { categories } from '@lamma/event-contracts';
import { preferences, type Preferences, type Inbox, type NoticeIntent } from '@lamma/validation';
import { load } from '@lamma/localization';
import { Button, Card, Skeleton, Toast, EmptyState, ErrorState, Input } from '@lamma/ui';
import { LocaleContext } from '../shell';
import { useInbox } from '../realtime/provider';
import './notices.css';

export default function Center() {
  const { t } = load(useContext(LocaleContext));
  return (
    <div className="noticeCenter">
      <h1>
        <Bell aria-hidden />
        {t('notifications')}
      </h1>
      <InboxContent />
    </div>
  );
}

function InboxContent() {
  const locale = useContext(LocaleContext),
    { t } = load(locale);
  const query = useInbox(),
    client = useQueryClient();
  const update = useMutation({
    mutationFn: notices.update,
    onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const first = query.data?.pages[0];
  const deviceChange =
    update.variables?.action === 'subscribe' || update.variables?.action === 'unsubscribe';
  if (query.error)
    return (
      <ErrorState label={t('retry')} retry={() => void query.refetch()}>
        {t(query.error.message === 'DENIED' ? 'auth.DENIED' : 'error')}
      </ErrorState>
    );
  if (!first) return <Skeleton label={t('loading')} />;
  const items = query.data!.pages.flatMap((p) => p.items);
  return (
    <>
      <details>
        <summary>
          <SlidersHorizontal aria-hidden />
          {t('n.prefs')}
        </summary>
        {/* A push refetch must not remount the device control mid-unsubscribe. */}
        <Settings
          key={JSON.stringify({ ...first.preferences, push: undefined })}
          data={first}
          save={update.mutateAsync}
          busy={update.isPending}
        />
      </details>
      {update.isError && !deviceChange && (
        <ErrorState label={t('retry')} retry={() => update.mutate(update.variables!)}>
          {t('error')}
        </ErrorState>
      )}
      {update.isSuccess && !deviceChange && <Toast>{t('p.saved')}</Toast>}
      <div className="noticeList" aria-live="polite">
        {!items.length && <EmptyState>{t('n.empty')}</EmptyState>}
        {items.map((item) => (
          <Card key={item.id} className={item.read ? 'seen' : 'fresh'}>
            <div className="noticeMeta">
              {item.kind === 'login' ? <ShieldCheck aria-hidden /> : <Bell aria-hidden />}
              {t(`n.${item.category}`)}
              {!item.read && <strong>{t('n.unread')}</strong>}
            </div>
            <h2>{t(item.kind === 'login' ? 'n.login' : 'n.update')}</h2>
            <time dateTime={item.createdAt}>
              {new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
                new Date(item.createdAt),
              )}
            </time>
            <div className="noticeActions">
              {!item.read && (
                <Button
                  disabled={update.isPending}
                  onClick={() => update.mutate({ action: 'read', id: item.id })}
                >
                  {t('n.read')}
                </Button>
              )}
              <Button
                className="subtle"
                disabled={update.isPending}
                onClick={() => update.mutate({ action: 'clear', id: item.id })}
              >
                {t('n.clear')}
              </Button>
            </div>
          </Card>
        ))}
      </div>
      {query.hasNextPage && (
        <Button disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          {t('n.more')}
        </Button>
      )}
    </>
  );
}
const clock = (min: number) => new Date(min * 60000).toISOString().slice(11, 16);
const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
function Settings({
  data,
  save,
  busy,
}: {
  data: Inbox;
  save: (intent: NoticeIntent) => Promise<unknown>;
  busy: boolean;
}) {
  const { t } = load(useContext(LocaleContext));
  const p = data.preferences;
  const [invalid, setInvalid] = useState(false);
  const { register, handleSubmit, watch } = useForm({
    defaultValues: {
      enabled: categories.filter((c) => c === 'security' || !p.disabled.includes(c)),
      email: p.email,
      quiet: !!p.quiet,
      start: clock(p.quiet?.start ?? 1320),
      end: clock(p.quiet?.end ?? 420),
    },
  });
  return (
    <Card>
      <form
        onSubmit={handleSubmit(async (v) => {
          const disabled: Preferences['disabled'] = [];
          for (const c of categories)
            if (c !== 'security' && !v.enabled.includes(c)) disabled.push(c);
          const next = preferences.safeParse({
            ...p,
            email: v.email,
            disabled,
            quiet: v.quiet ? { start: minutes(v.start), end: minutes(v.end) } : null,
          });
          setInvalid(!next.success);
          if (next.success)
            await save({ action: 'preferences', settings: next.data }).catch(() => {});
        })}
      >
        <div className="noticeGrid">
          {categories.map((c) => (
            <label key={c}>
              <input
                type="checkbox"
                value={c}
                disabled={c === 'security'}
                {...register('enabled')}
              />
              {t(`n.${c}`)}
            </label>
          ))}
        </div>
        <label>
          <input type="checkbox" {...register('email')} />
          {t('n.email')}
        </label>
        <label>
          <input type="checkbox" {...register('quiet')} />
          {t('n.quiet')}
        </label>
        {watch('quiet') && (
          <div className="noticeGrid">
            <label>
              {t('n.start')}
              <Input type="time" required {...register('start')} />
            </label>
            <label>
              {t('n.end')}
              <Input type="time" required {...register('end')} />
            </label>
          </div>
        )}
        {invalid && <p role="alert">{t('n.invalid')}</p>}
        <Button type="submit" disabled={busy}>
          {t('p.save')}
        </Button>
      </form>
      <Push publicKey={data.publicKey} save={save} busy={busy} />
    </Card>
  );
}
function Push({
  publicKey,
  save,
  busy,
}: {
  publicKey: string | null;
  save: (intent: NoticeIntent) => Promise<unknown>;
  busy: boolean;
}) {
  const { t } = load(useContext(LocaleContext));
  const [device, setDevice] = useState<PushSubscription | null>(null);
  const [failed, setFailed] = useState(false),
    [working, setWorking] = useState(false);
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    if (
      !('PushManager' in window) ||
      !('Notification' in window) ||
      !('serviceWorker' in navigator)
    )
      return;
    let current = true;
    void navigator.serviceWorker
      .getRegistration()
      .then((r) => r?.active ? r.pushManager.getSubscription() : null)
      .then((d) => {
        if (current) {
          setDevice(d ?? null);
          setSupported(true);
        }
      })
      .catch(() => {
        if (current) {
          setFailed(true);
          setSupported(true);
        }
      });
    return () => { current = false; };
  }, []);
  async function toggle() {
    setWorking(true);
    setFailed(false);
    try {
      if (device) {
        await save({ action: 'unsubscribe', endpoint: device.endpoint });
        await device.unsubscribe();
        setDevice(null);
      } else if (publicKey) {
        if ((await Notification.requestPermission()) !== 'granted') throw Error('DENIED');
        await navigator.serviceWorker.register('/sw.js');
        const registration = await navigator.serviceWorker.ready;
        const manager = registration.pushManager;
        const existing = await manager.getSubscription();
        const sub = existing ?? await manager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: publicKey,
        });
        try {
          const keys = sub.toJSON().keys!;
          await save({
            action: 'subscribe',
            device: { endpoint: sub.endpoint, p256dh: keys.p256dh!, auth: keys.auth! },
          });
        } catch (error) {
          // Roll back only the subscription created by this attempt.
          if (!existing) await sub.unsubscribe().catch(() => setDevice(sub));
          throw error;
        }
        setDevice(sub);
      }
    } catch {
      setFailed(true);
    } finally {
      setWorking(false);
    }
  }
  if (!supported || (!device && !publicKey)) return <p>{t('n.unavailable')}</p>;
  return (
    <>
      <Button disabled={busy || working} className="subtle" onClick={toggle}>
        {t(device ? 'n.stop' : 'n.push')}
      </Button>
      {failed && <p role="alert">{t('n.pushError')}</p>}
    </>
  );
}
