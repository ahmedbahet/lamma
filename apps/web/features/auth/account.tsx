'use client';
import { useState, useEffect, useMemo, useCallback, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import {
  QueryClient,
  QueryClientProvider,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query';
import { Smile, Languages, MessageCircle, ShieldCheck, Smartphone, LogOut } from 'lucide-react';
import { Button, Card, Dialog, ErrorState, Input, OfflineBanner, Skeleton } from '@lamma/ui';
import { load, messages, type Locale, type Key } from '@lamma/localization';
import { authRequest } from '@lamma/api-client';
import { type AuthInput } from '@lamma/validation';
import { Gathering } from '../gathering';
import { useSocketEvent } from '../realtime/useSocketEvent';
import { submit, useAccount } from './api';
import { useChallenge } from './store';
import { passkey } from './passkeys';
import { SuspendedAppeals } from './suspended-appeals';

export type Screen =
  'welcome' | 'login' | 'verify' | 'register' | 'forgotTitle' | 'reset' | 'onboarding' | 'sessions';
type Props = { locale: Locale; screen: Screen };
type Labels = ReturnType<typeof load>['t'];
type Fields = Omit<AuthInput<'register'>, 'terms' | 'privacy'> & {
  phone: string;
  terms: boolean;
  privacy: boolean;
};
type Work = (task: () => Promise<void>) => Promise<void>;
export function AccountPage(props: Props) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <Account {...props} />
    </QueryClientProvider>
  );
}
function Account({ screen, locale }: Props) {
  const { t } = load(locale);
  const account = useAccount();
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<Key>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);
  const work: Work = async (task) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await task();
    } catch (e) {
      const k = 'auth.' + (e instanceof Error ? e.message : '');
      setError(k in messages.en ? (k as Key) : 'error');
    } finally {
      setBusy(false);
    }
  };
  function toggle() {
    document.cookie =
      'locale=' + (locale === 'en' ? 'ar-EG' : 'en') + '; Path=/; SameSite=Lax; Max-Age=31536000';
    location.reload();
  }
  const denied = ['sessions', 'onboarding'].includes(screen) && !account.data?.authenticated;
  let content: ReactNode;
  if (account.isError)
    content = (
      <ErrorState label={t('retry')} retry={() => void account.refetch()}>
        {t('error')}
      </ErrorState>
    );
  else if (account.isPending) content = <Skeleton label={t('loading')} />;
  else if (denied)
    content = (
      <>
        <p>{t('auth.DENIED')}</p>
        <a className="button" href="/login">
          {t('auth.login')}
        </a>
        <a className="text-link" href="/welcome">
          {t('auth.welcomeLink')}
        </a>
      </>
    );
  else if (screen === 'sessions') content = <Devices t={t} locale={locale} work={work} />;
  else if (screen === 'onboarding') content = <Onboard t={t} work={work} />;
  else if (screen === 'verify') content = <Verify t={t} work={work} />;
  else content = <Form screen={screen} t={t} work={work} />;
  return (
    <main className="account-page">
      <div className="account-top">
        <a className="brand" href="/home">
          <Smile />
          {t('brand')}
        </a>
        <button onClick={toggle}>
          <Languages />
          {t('switchLanguage')}
        </button>
      </div>
      {offline && <OfflineBanner>{t('offline')}</OfflineBanner>}
      <div className="account-frame">
        <aside className="account-art">
          <strong>{t('auth.tag')}</strong>
          <Gathering />
        </aside>
        <Card>
          <h1>{t(('auth.' + screen) as Key)}</h1>
          <fieldset className="account-stack" disabled={offline || busy} aria-busy={busy}>
            {content}
            {screen === 'login' && account.data && !account.data.authenticated && <SuspendedAppeals locale={locale} />}
            {busy && <span role="status">{t('loading')}</span>}
            {error && (
              <ErrorState label={t('retry')} retry={() => setError(undefined)}>
                {t(error)}
              </ErrorState>
            )}
          </fieldset>
        </Card>
      </div>
    </main>
  );
}
function Policy({ t }: { t: Labels }) {
  return (
    <div className="policy">
      {(['auth.termsLink', 'auth.privacyLink'] as const).map((key) => (
        <Dialog
          key={key}
          trigger={
            <button className="text-link" type="button">
              {t(key)}
            </button>
          }
          title={t(key)}
          close={t('close')}
        >
          <p>{t('auth.review')}</p>
        </Dialog>
      ))}
    </div>
  );
}
function Form({ screen, t, work }: { screen: Screen; t: Labels; work: Work }) {
  const { register, handleSubmit, getValues } = useForm<Fields>({
    defaultValues: { phone: '+20', marketing: false },
  });
  const { check, set } = useChallenge();
  const router = useRouter();
  const [done, setDone] = useState(false);
  const start = async (purpose: 'register' | 'login' | 'recovery') => {
    const phone = getValues('phone').replace(/[\s()-]/g, '');
    const result =
      purpose === 'recovery'
        ? await submit('recovery/start', { phone })
        : await submit('verification/start', { phone, purpose });
    set({ ...result, phone, purpose });
    router.push('/auth/verify');
  };
  const send = handleSubmit((data) =>
    work(async () => {
      if (screen === 'welcome' || screen === 'forgotTitle')
        return start(screen === 'welcome' ? 'register' : 'recovery');
      if (screen === 'login') {
        await submit('login', {
          phone: data.phone.replace(/[\s()-]/g, ''),
          password: data.password,
        });
        location.assign('/home');
        return;
      }
      if (!check) throw Error('VERIFICATION_FAILED');
      if (screen === 'reset') {
        await submit('recovery/complete', {
          id: check.id,
          password: data.password,
          confirmPassword: data.confirmPassword,
        });
        set();
        setDone(true);
        return;
      }
      const {
        privateName,
        displayName,
        username,
        birthDate,
        email,
        password,
        confirmPassword,
        terms,
        privacy,
        marketing,
      } = data;
      if (!terms || !privacy) throw Error('INVALID_INPUT');
      await submit('register', {
        id: check.id,
        privateName,
        displayName,
        username,
        birthDate,
        email,
        password,
        confirmPassword,
        terms,
        privacy,
        marketing,
      });
      set();
      location.assign('/onboarding');
    }),
  );
  function field(
    key:
      | 'phone'
      | 'password'
      | 'confirmPassword'
      | 'birthDate'
      | 'email'
      | 'privateName'
      | 'displayName'
      | 'username',
    type = 'text',
    autoComplete = 'off',
  ) {
    return (
      <label className="field">
        {t(('auth.' + key) as Key)}
        <Input
          {...register(key)}
          required
          type={type}
          dir={type === 'tel' ? 'ltr' : 'auto'}
          autoComplete={autoComplete}
        />
      </label>
    );
  }
  if (done)
    return (
      <>
        <p role="status">{t('auth.resetDone')}</p>
        <a className="button" href="/login">
          {t('auth.login')}
        </a>
      </>
    );
  if (
    (screen === 'register' && check?.purpose !== 'register') ||
    (screen === 'reset' && check?.purpose !== 'recovery')
  )
    return <StartAgain t={t} />;
  return (
    <form onSubmit={send}>
      {screen === 'forgotTitle' && <p>{t('auth.recoverNote')}</p>}
      {screen === 'register' ? (
        <>
          <label className="field">
            {t('auth.phone')}
            <Input name="phone" readOnly dir="ltr" value={check?.phone} />
          </label>
          {field('privateName', 'text', 'name')}
          {field('displayName', 'text', 'nickname')}
          {field('username', 'text', 'username')}
          <small>{t('auth.choose')}</small>
          {field('birthDate', 'date', 'bday')}
          {field('email', 'email', 'email')}
        </>
      ) : (
        screen !== 'reset' && field('phone', 'tel', 'tel')
      )}
      {screen === 'login' && field('password', 'password', 'current-password')}
      {(screen === 'reset' || screen === 'register') && (
        <>
          {field('password', 'password', 'new-password')}
          <small>{t('auth.hint')}</small>
          {field('confirmPassword', 'password', 'new-password')}
        </>
      )}
      {screen === 'register' && (
        <>
          {(['terms', 'privacy', 'marketing'] as const).map((key) => (
            <label className="check" key={key}>
              <input type="checkbox" required={key !== 'marketing'} {...register(key)} />
              {t(('auth.' + key) as Key)}
            </label>
          ))}
          <Policy t={t} />
        </>
      )}
      <Button type="submit">
        {screen === 'login' ? (
          t('auth.login')
        ) : screen === 'register' ? (
          t('auth.welcomeLink')
        ) : screen === 'reset' ? (
          t('auth.reset')
        ) : (
          <>
            <MessageCircle />
            {t('auth.continue')}
          </>
        )}
      </Button>
      {screen === 'login' && (
        <>
          <Button
            className="quiet"
            onClick={() =>
              work(async () => {
                await passkey('login');
                location.assign('/home');
              })
            }
          >
            {t('auth.useKey')}
          </Button>
          <a className="text-link" href="/forgot-password">
            {t('auth.forgot')}
          </a>
          <Button className="quiet" onClick={() => work(() => start('login'))}>
            {t('auth.continue')}
          </Button>
          <a className="text-link" href="/welcome">
            {t('auth.welcomeLink')}
          </a>
        </>
      )}
      {(screen === 'welcome' || screen === 'forgotTitle') && (
        <a className="button quiet" href="/login">
          {t('auth.login')}
        </a>
      )}
      {screen === 'welcome' && <Policy t={t} />}
    </form>
  );
}
function StartAgain({ t }: { t: Labels }) {
  return (
    <>
      <p>{t('auth.missing')}</p>
      <a className="button" href="/welcome">
        {t('auth.welcome')}
      </a>
      <a className="text-link" href="/login">
        {t('auth.login')}
      </a>
    </>
  );
}
function Verify({ t, work }: { t: Labels; work: Work }) {
  const { check, set } = useChallenge();
  const router = useRouter();
  const [confirmed, setConfirmed] = useState(false);

  const input = useMemo(
    () => (check ? { id: check.id, purpose: check.purpose } : undefined),
    [check],
  );
  const query = useQuery({
    queryKey: ['auth', 'verification', input?.id],
    queryFn: () => authRequest('verification/status', input!),
    enabled: !!input && !confirmed,
    refetchInterval: (q) =>
      q.state.data?.status === 'expired' || q.state.data?.status === 'verified' ? false : 2300,
  });
  const onEvent = useCallback(() => setConfirmed(true), []);
  useSocketEvent(confirmed ? undefined : input, onEvent);

  if (!check || !input) return <StartAgain t={t} />;
  if (query.data?.status === 'expired')
    return (
      <>
        <p>{t('auth.expired')}</p>
        <StartAgain t={t} />
      </>
    );
  const verified = confirmed || query.data?.status === 'verified';
  const body =
    'LAMMA ' +
    check.purpose.toUpperCase() +
    '\n\nVerification: ' +
    check.code +
    '\n\nI requested this login myself.';
  const advance = () =>
    work(async () => {
      const { next } = await submit('verification/complete', input);
      if (next === 'register' || next === 'reset')
        router.push(next === 'register' ? '/register' : '/reset-password');
      else {
        set();
        location.assign(next === 'home' ? '/home' : '/login');
      }
    });
  return (
    <>
      <bdi>{check.phone}</bdi>
      <div className="notice">
        <ShieldCheck />
        {t('auth.warning')}
      </div>
      {check.purpose === 'login' && <p>{t('auth.known')}</p>}
      <p role="status">{t(verified ? 'auth.verified' : 'auth.waiting')}</p>
      {verified ? (
        <Button onClick={advance}>{t('auth.next')}</Button>
      ) : check.mock ? (
        <Button
          onClick={() =>
            work(async () => {
              await submit('verification/mock', { ...input, code: check.code });
            })
          }
        >
          {t('auth.mock')}
        </Button>
      ) : (
        <a
          className="button"
          rel="noreferrer"
          target="_blank"
          href={'https://wa.me/' + check.recipient + '?text=' + encodeURIComponent(body)}
        >
          {t('auth.open')}
        </a>
      )}
      {query.isError && !verified && (
        <ErrorState label={t('retry')} retry={() => void query.refetch()}>
          {t('error')}
        </ErrorState>
      )}
      <a className="text-link" href="/welcome">
        {t('auth.welcome')}
      </a>
    </>
  );
}
function Onboard({ t, work }: { t: Labels; work: Work }) {
  const [code, setCode] = useState<string>(),
    [done, setDone] = useState(false);
  return (
    <>
      <p>{t('auth.onboardHint')}</p>
      {done ? (
        <p role="status">{t('auth.emailDone')}</p>
      ) : (
        <Button
          onClick={() =>
            work(async () => {
              if (!code) setCode((await submit('email/start', {})).mockCode);
              else {
                await submit('email/complete', { code });
                setCode(undefined);
                setDone(true);
              }
            })
          }
        >
          {t(code ? 'auth.emailMock' : 'auth.emailStart')}
        </Button>
      )}
      <a className="button quiet" href="/games">
        {t('auth.game')}
      </a>
      <a className="text-link" href="/home">
        {t('auth.skip')}
      </a>
    </>
  );
}
function Devices({ t, locale, work }: { t: Labels; locale: Locale; work: Work }) {
  const [revoked, setRevoked] = useState(false);
  const [added, setAdded] = useState(false);
  const form = useForm<{ password: string }>();
  const list = useInfiniteQuery({
    queryKey: ['auth', 'sessions'],
    initialPageParam: '',
    queryFn: ({ pageParam }) => authRequest('sessions', pageParam ? { cursor: pageParam } : {}),
    getNextPageParam: (last) => last.nextCursor,
  });
  if (list.isPending) return <Skeleton label={t('loading')} />;
  if (list.isError)
    return (
      <ErrorState retry={() => void list.refetch()} label={t('retry')}>
        {t('error')}
      </ErrorState>
    );
  const rows = list.data.pages.flatMap((p) => p.items);
  const logout = (all: boolean) =>
    work(async () => {
      await submit('logout', { all });
      location.assign('/welcome');
    });
  return (
    <>
      {!rows.length && <p>{t('empty')}</p>}
      {rows.map((row) => (
        <div key={row.id} className="account-row device">
          <Smartphone />
          <div>
            <strong>{t(row.current ? 'auth.current' : 'auth.other')}</strong>
            <br />
            <small>
              <bdi>{new Date(row.createdAt).toLocaleString(locale)}</bdi>
            </small>
          </div>
          {!row.current && (
            <Button
              className="quiet"
              onClick={() =>
                work(async () => {
                  await submit('sessions/revoke', { id: row.id });
                  await list.refetch();
                  setRevoked(true);
                })
              }
            >
              {t('auth.revoke')}
            </Button>
          )}
        </div>
      ))}
      {revoked && <p role="status">{t('auth.revoked')}</p>}
      {list.hasNextPage && (
        <Button className="quiet" onClick={() => list.fetchNextPage()}>
          {t('auth.more')}
        </Button>
      )}
      {added ? (
        <p role="status">{t('auth.keyAdded')}</p>
      ) : (
        <form
          onSubmit={form.handleSubmit(({ password }) =>
            work(async () => {
              await passkey('register', password);
              form.reset();
              setAdded(true);
              await list.refetch();
            }),
          )}
        >
          <label className="field">
            {t('auth.password')}
            <Input
              required
              type="password"
              autoComplete="current-password"
              {...form.register('password')}
            />
          </label>
          <Button className="quiet" type="submit">
            {t('auth.addKey')}
          </Button>
        </form>
      )}
      <Button onClick={() => logout(false)}>
        <LogOut />
        {t('auth.logout')}
      </Button>
      <Button className="quiet" onClick={() => logout(true)}>
        {t('auth.all')}
      </Button>
      <a className="text-link" href="/home">
        {t('home')}
      </a>
    </>
  );
}
