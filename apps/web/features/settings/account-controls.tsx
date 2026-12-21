'use client';

import { useContext, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button, ErrorState, Input, Toast } from '@lamma/ui';
import { load, settingsCopy } from '@lamma/localization';
import { authRequests, type AuthResult } from '@lamma/validation';
import { submit } from '../auth/api';
import { useOnline } from '../messaging/common';
import { LocaleContext } from '../shell';

export function AccountControls({ mockPhone, mockEmail }: { mockPhone: boolean; mockEmail: boolean }) {
  return <>
    <Rename />
    {mockPhone && <MockPhone />}
    {mockEmail && <><MockEmail /><MockEmailReplacement /></>}
  </>;
}

function useAccountAction() {
  const locale = useContext(LocaleContext);
  const online = useOnline();
  const { t } = load(locale);
  const c = settingsCopy[locale];
  const [state, setState] = useState<'idle' | 'pending' | 'success' | 'error' | 'invalid'>('idle');
  async function run(work: () => Promise<void>, success: 'idle' | 'success' = 'success') {
    if (!online || state === 'pending') return;
    setState('pending');
    try {
      await work();
      setState(success);
    } catch {
      setState('error');
    }
  }
  const feedback = (retry: () => void) => <>
    {state === 'pending' && <p role="status">{t('loading')}</p>}
    {state === 'success' && <Toast>{t('p.saved')}</Toast>}
    {state === 'invalid' && <p role="alert">{t('p.invalid')}</p>}
    {state === 'error' && <ErrorState label={t('retry')} retry={retry}>{t('error')}</ErrorState>}
  </>;
  return { t, c, run, state, setState, feedback, disabled: !online || state === 'pending' };
}

function Rename() {
  const { t, c, run, feedback, disabled, setState } = useAccountAction();
  const { handleSubmit, register, reset } = useForm<{ username: string; password: string }>();
  const change = handleSubmit((values) => {
    const parsed = authRequests.username.safeParse(values);
    if (!parsed.success) { setState('invalid'); return; }
    return run(async () => { await submit('username', parsed.data); reset(); });
  });
  return <form onSubmit={change}>
    <h2>{c.changeUsername}</h2>
    <label>{t('auth.username')}<Input dir="auto" autoComplete="username" required maxLength={24} {...register('username')} /></label>
    <label>{t('auth.password')}<Input type="password" autoComplete="current-password" required {...register('password')} /></label>
    {feedback(() => void change())}
    <Button disabled={disabled} type="submit">{t('p.save')}</Button>
  </form>;
}

function MockPhone() {
  const { t, c, run, feedback, disabled, setState } = useAccountAction();
  const [challenge, setChallenge] = useState<AuthResult<'verification/start'>>();
  const { handleSubmit, register, reset } = useForm<{ phone: string; password: string }>();
  const change = handleSubmit(({ phone, password }) => {
    if (!challenge) {
      const parsed = authRequests['verification/start'].safeParse({ phone, purpose: 'phone_change' });
      if (!parsed.success) { setState('invalid'); return; }
      return run(async () => {
        const issued = await submit('verification/start', parsed.data);
        if (!issued.mock) throw Error('UNAVAILABLE');
        setChallenge(issued);
      }, 'idle');
    }
    return run(async () => {
      const request = { purpose: 'phone_change' as const, id: challenge.id };
      await submit('verification/mock', { ...request, code: challenge.code });
      const result = await submit('verification/complete', { ...request, password });
      if (result.next !== 'home') throw Error('VERIFICATION_FAILED');
      setChallenge(undefined);
      reset();
    });
  });
  return <form onSubmit={change}>
    <h2>{c.changeTestPhone}</h2>
    <label>{t('auth.phone')}<Input type="tel" dir="ltr" required readOnly={!!challenge} {...register('phone')} /></label>
    {challenge && <>
      <label>{t('auth.password')}<Input type="password" autoComplete="current-password" required {...register('password')} /></label>
      <Button type="button" disabled={disabled} onClick={() => {
        reset();
        setChallenge(undefined);
        setState('idle');
      }}>{t('p.cancel')}</Button>
    </>}
    {feedback(() => void change())}
    <Button disabled={disabled} type="submit">{challenge ? c.confirmTestPhone : c.startTestPhone}</Button>
  </form>;
}

function MockEmail() {
  const { c, run, feedback, disabled, state } = useAccountAction();
  const verify = () => run(async () => {
    const { mockCode } = await submit('email/start', {});
    if (!mockCode) throw Error('UNAVAILABLE');
    await submit('email/complete', { code: mockCode });
  });
  return <section>
    <h2>{c.testEmail}</h2>
    {feedback(() => void verify())}
    <Button disabled={disabled || state === 'success'} onClick={() => void verify()}>{c.testEmail}</Button>
  </section>;
}

function MockEmailReplacement() {
  const { t, c, run, feedback, disabled, setState } = useAccountAction();
  const { handleSubmit, register, resetField } = useForm<{ email: string; password: string }>();
  const change = handleSubmit(({ email, password }) => {
    const replacement = authRequests['email/change/start'].safeParse({ email: email.trim() });
    if (!replacement.success || !password || password.length > 1024) { setState('invalid'); return; }
    return run(async () => {
      try {
        const { id, mockCode } = await submit('email/change/start', replacement.data);
        await submit('email/change/complete', { id, code: mockCode, password });
        resetField('email');
      } finally {
        resetField('password');
      }
    });
  });
  return <form onSubmit={change}>
    <h2>{c.changeTestEmail}</h2>
    <label>{t('auth.email')}<Input type="email" dir="ltr" autoComplete="email" required maxLength={254}
      {...register('email')} /></label>
    <label>{t('auth.password')}<Input type="password" autoComplete="current-password" required maxLength={1024}
      {...register('password')} /></label>
    {feedback(() => void change())}
    <Button disabled={disabled} type="submit">{c.changeTestEmail}</Button>
  </form>;
}
