'use client';

import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { support } from '@lamma/api-client';
import { load, supportCopy, type Locale } from '@lamma/localization';
import { Button, Input } from '@lamma/ui';
import { clientId } from '../messaging/common';

type Decisions = Awaited<ReturnType<typeof support.suspendedDecisions>>;

export function SuspendedAppeals({ locale }: { locale: Locale }) {
  const { t } = load(locale);
  const copy = supportCopy[locale];
  const form = useForm<{ phone: string; password: string; decision: string; reason: string }>();
  const [decisions, setDecisions] = useState<Decisions>();
  const [error, setError] = useState<string>();
  const last = useRef<{ decision: string; reason: string; requestId: string } | null>(null);
  const decision = form.watch('decision');
  const canAppeal = decisions?.items.some((row) => row.id === decision && !row.appealed && row.outcome !== 'OVERTURN');
  return <details>
    <summary className="min-h-11">{copy.suspendedAppeals}</summary>
    <form onSubmit={form.handleSubmit(async ({ phone, password, decision, reason }, event) => {
      setError(undefined);
      try {
        const operation = (event?.nativeEvent as SubmitEvent | undefined)?.submitter?.getAttribute('value');
        if (operation === 'appeal' && canAppeal) {
          const trimmed = reason.trim();
          if (last.current?.decision !== decision || last.current.reason !== trimmed)
            last.current = { decision, reason: trimmed, requestId: clientId() };
          await support.suspendedAppeal(decision, phone, password, { reason: trimmed, requestId: last.current.requestId });
          setDecisions((page) => page && ({
            ...page, items: page.items.map((row) => row.id === decision ? { ...row, appealed: true } : row),
          }));
          form.resetField('decision');
          form.resetField('reason');
        } else {
          const more = operation === 'more' && decisions?.nextCursor;
          const next = await support.suspendedDecisions(phone, password, more || undefined);
          setDecisions(more && decisions ? { ...next, items: [...decisions.items, ...next.items] } : next);
          form.resetField('decision');
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'UNAVAILABLE');
      } finally {
        form.resetField('password');
      }
    })}>
      <label className="field">{t('auth.phone')}
        <Input type="tel" dir="ltr" autoComplete="tel" required {...form.register('phone')} />
      </label>
      <label className="field">{t('auth.password')}
        <Input type="password" autoComplete="current-password" required maxLength={1024} {...form.register('password')} />
      </label>
      <Button type="submit" value="list" disabled={form.formState.isSubmitting}>{copy.findDecisions}</Button>
      {decisions && !decisions.items.length && <p role="status">{copy.empty}</p>}
      {!!decisions?.items.length && <label className="field">{copy.appeals}
        <select className="min-h-11" {...form.register('decision')}>
          <option value="">{copy.appeals}</option>
          {decisions.items.map((row) => <option key={row.id} value={row.id}>
            {copy.outcomes[row.outcome]} · {row.policyCode}{row.appealed ? ' · ' + copy.appealed : ''}
          </option>)}
        </select>
      </label>}
      {canAppeal && <>
        <label className="field">{copy.body}
          <textarea dir="auto" maxLength={1000} {...form.register('reason')} />
        </label>
        <Button type="submit" value="appeal" disabled={form.formState.isSubmitting}>{copy.appeal}</Button>
      </>}
      {decisions?.nextCursor && <Button type="submit" value="more" disabled={form.formState.isSubmitting}>{copy.more}</Button>}
      {error && <p role="alert">{error === 'RATE_LIMITED' ? t('auth.RATE_LIMITED') : error === 'DENIED' ? t('denied') : t('error')}</p>}
      {form.formState.isSubmitting && <p role="status">{t('loading')}</p>}
    </form>
  </details>;
}
