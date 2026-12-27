'use client';
import {Install} from './install';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  House,
  Gamepad2,
  Compass,
  Heart,
  MessagesSquare,
  Bell,
  Search,
  Wallet,
  UserRound,
  Languages,
  Sun,
  Moon,
  Monitor,
  ArrowUpRight,
} from 'lucide-react';
import { type Locale, load } from '@lamma/localization';
import { Card, EmptyState, OfflineBanner, ErrorState, Skeleton } from '@lamma/ui';
import { RealtimeProvider, UnreadBadge } from './realtime/provider';
import { Gathering } from './gathering';
import { WalletBalance } from './economy/balance';
const navigation = {
  home: House,
  games: Gamepad2,
  discover: Compass,
  dating: Heart,
  chats: MessagesSquare,
};
const tools = { search: Search, wallet: Wallet, notifications: Bell, profile: UserRound };
const icons = { ...navigation, ...tools };
export const LocaleContext = createContext<Locale>('ar-EG');
export const ShellPreferences = createContext<{
  mode: string;
  setTheme: (value: string) => void;
  setLocale: (value: Locale) => void;
  reduceMotion: boolean;
  largeText: boolean;
  dataSaver: boolean;
  setReduceMotion: (value: boolean) => void;
  setLargeText: (value: boolean) => void;
  setDataSaver: (value: boolean) => void;
} | null>(null);
const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T)[];
function save(key: 'theme' | 'locale' | 'reduceMotion' | 'largeText' | 'dataSaver', value: string) {
  document.cookie =
    key +
    '=' +
    encodeURIComponent(value) +
    '; Path=/; Max-Age=31536000; SameSite=Lax' +
    (location.protocol === 'https:' ? '; Secure' : '');
}
export function Shell({
  children,
  locale,
  theme,
  dating = true,
  devicePreferences,
}: {
  children: ReactNode;
  locale: Locale;
  theme: string;
  dating?: boolean;
  devicePreferences?: { reduceMotion: boolean; largeText: boolean; dataSaver: boolean };
}) {
  const path = usePathname();
  const titleKey = (['home', 'games', 'discover', 'chats', 'notifications'] as const).find(
    (key) => path === '/' + key,
  );
  const [language, setLanguage] = useState(locale);
  const [mode, setMode] = useState(theme);
  const [reduceMotion, setReduceMotion] = useState(devicePreferences?.reduceMotion ?? false);
  const [largeText, setLargeText] = useState(devicePreferences?.largeText ?? false);
  const [dataSaver, setDataSaver] = useState(devicePreferences?.dataSaver ?? false);
  const [offline, setOffline] = useState(false);
  const { t } = load(language);
  const Theme = mode === 'light' ? Sun : mode === 'system' ? Monitor : Moon;
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator)
      void navigator.serviceWorker.register('/sw.js').catch(() => {});
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);
  function changeLocale(next: Locale) {
    document.documentElement.lang = next;
    document.documentElement.dir = load(next).dir;
    save('locale', next);
    setLanguage(next);
  }
  function changeTheme(value: string) {
    document.documentElement.dataset.theme = value;
    save('theme', value);
    setMode(value);
  }
  return (
    <LocaleContext.Provider value={language}>
      {titleKey && <title>{`${t(titleKey)} · ${t('brand')}`}</title>}
      <ShellPreferences.Provider value={{
        mode, setTheme: changeTheme, setLocale: changeLocale, reduceMotion, largeText, dataSaver,
        setReduceMotion(value) {
          document.documentElement.dataset.reduceMotion = String(value);
          save('reduceMotion', String(value));
          setReduceMotion(value);
        },
        setLargeText(value) {
          document.documentElement.dataset.largeText = String(value);
          save('largeText', String(value));
          setLargeText(value);
        },
        setDataSaver(value) {
          save('dataSaver', String(value));
          setDataSaver(value);
        },
      }}>
      <RealtimeProvider>
        <header>
          <Link className="brand" href="/home">
            <svg viewBox="0 0 40 40" width="36" aria-hidden="true">
              <rect x="1" y="1" width="38" height="38" rx="14" fill="var(--primary)" />
              <path
                d="M10 21q10 16 20 0M15 13v3m10-3v3"
                stroke="var(--ink)"
                strokeWidth="3"
                strokeLinecap="round"
                fill="none"
              />
            </svg>
            {t('brand')}
          </Link>
          <div className="tools">
            {keys(tools).map((key) => {
              const Icon = tools[key];
              return (
                <Link
                  key={key}
                  href={key === 'profile' ? '/profile/me' : '/' + key}
                  aria-label={t(key)}
                  title={t(key)}
                >
                  <Icon />
                  {key === 'notifications' && <UnreadBadge />}
                  {key === 'wallet' && <WalletBalance locale={language} />}
                </Link>
              );
            })}
          </div>
          <div className="prefs">
            <button type="button" onClick={() => changeLocale(language === 'en' ? 'ar-EG' : 'en')} aria-label={t('switchLanguage')}>
              <Languages />
              <span>{t('switchLanguage')}</span>
            </button>
            <label>
              <Theme />
              <select
                value={mode}
                aria-label={t('theme')}
                onChange={(e) => changeTheme(e.target.value)}
              >
                {(['dark', 'light', 'system'] as const).map((v) => (
                  <option key={v} value={v}>
                    {t(v)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </header>
        <nav aria-label={t('nav')}>
          {keys(navigation)
            .filter((key) => dating || key !== 'dating')
            .map((key) => {
              const Icon = navigation[key];
              return (
                <Link
                  key={key}
                  href={'/' + key}
                  aria-current={
                    path === '/' + key || (key === 'dating' && path.startsWith('/dating/'))
                      ? 'page'
                      : undefined
                  }
                >
                  <Icon />
                  {t(key)}
                </Link>
              );
            })}
        </nav>
        <main>
          {path==='/home' && <Install locale={language} />}
          {offline && <OfflineBanner>{t('offline')}</OfflineBanner>}
          {children}
        </main>
      </RealtimeProvider>
      </ShellPreferences.Provider>
    </LocaleContext.Provider>
  );
}
export function Placeholder({ page }: { page: keyof typeof icons }) {
  const { t } = load(useContext(LocaleContext));
  const Icon = icons[page];
  return (
    <>
      <h1>
        <Icon />
        {t(page)}
      </h1>
      {page === 'home' ? (
        <>
          <section className="hero">
            <div>
              <h2>{t('tagline')}</h2>
              <Link href="/welcome" className="button">
                {t('auth.welcomeLink')}
              </Link>
              <Link href="/games" className="button">
                <Gamepad2 />
                {t('play')}
              </Link>
            </div>
            <Gathering />
          </section>
          <div className="shortcuts">
            {(['discover', 'chats'] as const).map((key) => {
              const Tile = icons[key];
              return (
                <Link href={'/' + key} key={key}>
                  <Tile />
                  {t(key)}
                  <ArrowUpRight className="arrow" />
                </Link>
              );
            })}
          </div>
        </>
      ) : (
        <Card>
          <EmptyState>
            <Icon size={56} />
            <h2>{t('soon')}</h2>
            <p>{t('empty')}</p>
          </EmptyState>
        </Card>
      )}
    </>
  );
}
export function Loading() {
  return <Skeleton label={load(useContext(LocaleContext)).t('loading')} />;
}
export function Failure({ reset }: { reset: () => void }) {
  const { t } = load(useContext(LocaleContext));
  return (
    <ErrorState label={t('retry')} retry={reset}>
      {t('error')}
    </ErrorState>
  );
}
