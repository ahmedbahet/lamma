'use client';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { startAuthentication } from '@simplewebauthn/browser';
import { staffText } from '@lamma/localization';
import { staffRequest } from '@lamma/api-client';
import { staffChallenge, staffLogin, staffOk } from '@lamma/validation';
import Desk from './desk';
export default function Staff() {
  const [locale, setLocale] = useState<'ar-EG' | 'en'>('ar-EG'),
    [online, setOnline] = useState(true),
    [active, setActive] = useState(false),
    [error, setError] = useState(false);
  const t = staffText[locale];
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<{ code: string }>();
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  useEffect(() => {
    if (active) {
      const timer = setTimeout(() => setActive(false), 600000);
      return () => clearTimeout(timer);
    }
  }, [active]);
  async function login({ code }: { code: string }) {
    setError(false);
    try {
      const { challenge } = await staffRequest('challenge', staffChallenge);
      const credential = await startAuthentication({
        optionsJSON: { challenge, userVerification: 'required', timeout: 90000 },
      });
      await staffRequest('login', staffOk, staffLogin.parse({ code, challenge, credential }));
      setActive(true);
    } catch {
      setError(true);
    } finally {
      reset();
    }
  }
  async function logout() {
    setActive(false);
    try {
      await staffRequest('logout', staffOk);
    } catch {
      setError(true);
    }
  }
  return (
    <main lang={locale} dir={locale === 'en' ? 'ltr' : 'rtl'}>
      <header>
        <strong>{t.title}</strong>
        <button onClick={() => setLocale(locale === 'en' ? 'ar-EG' : 'en')}>{t.language}</button>
        {active && <button onClick={logout}>{t.exit}</button>}
      </header>
      {!online && <p role="alert">{t.offline}</p>}
      {error && <p role="alert">{t.denied}</p>}
      {active && <Desk locale={locale} />}
      {!active && (
        <section className="login">
          <h1>{t.login}</h1>
          <form onSubmit={handleSubmit(login)}>
            <label>
              {t.code}
              <input
                {...register('code')}
                required
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                dir="ltr"
              />
            </label>
            <button type="submit" disabled={!online || isSubmitting}>
              {isSubmitting ? t.loading : error ? t.retry : t.enter}
            </button>
          </form>
        </section>
      )}
    </main>
  );
}
