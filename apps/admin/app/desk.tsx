'use client';
import { ApprovalForm } from './approval';
import { useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery, useMutation } from '@tanstack/react-query';
import { staffRequest } from '@lamma/api-client';
import { staffText, staffLabels } from '@lamma/localization';
import {
  staffNavigation,
  staffRows,
  staffCommand,
  staffOk,
  type StaffCommand,
  type StaffQuery,
} from '@lamma/validation';
import { mayManage } from '@lamma/permissions';
type Props = { locale: keyof typeof staffText };
export default function Desk(props: Props) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <Workspace {...props} />
    </QueryClientProvider>
  );
}
function Workspace({ locale }: Props) {
  const t = staffText[locale],
    label = (key: string) => staffLabels[key]?.[locale === 'en' ? 1 : 0] ?? key;
  const session = useQuery({
    queryKey: ['staff', 'session'],
    queryFn: () => staffRequest('session', staffNavigation),
  });
  const [filter, set] = useState<StaffQuery>({ section: '' });
  const section = filter.section || session.data?.sections[0] || '';
  const role = session.data?.role ?? '';
  const manage = mayManage(role, section);
  const rows = useQuery({
    queryKey: ['staff', role, section, filter],
    enabled: Boolean(section && session.data),
    queryFn: () => staffRequest('section', staffRows, { ...filter, section }),
  });
  const mutation = useMutation({
    mutationFn: (input: StaffCommand) =>
      staffRequest('command', staffOk, staffCommand.parse(input)),
    onSuccess: () => rows.refetch(),
  });
  const act = (c: StaffCommand) => {
    if (!mutation.isPending && window.confirm(label('confirm'))) mutation.mutate(c);
  };
  const last = rows.data?.at(-1)?.id;
  return (
    <>
      <nav>
        {session.data?.sections.map((s) => (
          <button
            key={s}
            aria-current={s === section}
            onClick={() => {
              mutation.reset();
              set({ section: s });
            }}
          >
            {label(s)}
          </button>
        ))}
      </nav>
      <section key={section}>
        {manage && ['staff', 'economy'].includes(section) && (
          <ApprovalForm section={section} locale={locale} />
        )}
        <h1>{label(section)}</h1>
        {(rows.isLoading || session.isLoading || mutation.isPending) && (
          <p role="status">{t.loading}</p>
        )}
        {(session.error || rows.error || mutation.error) && (
          <p role="alert">
            {t.denied}{' '}
            <button
              onClick={() => {
                mutation.reset();
                void session.refetch();
                if (section) void rows.refetch();
              }}
            >
              {t.retry}
            </button>
          </p>
        )}
        {mutation.isSuccess && <p role="status">{t.saved}</p>}
        {section === 'users' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              set({ section, search: String(new FormData(e.currentTarget).get('search')) });
            }}
          >
            <input aria-label={label('search')} name="search" dir="auto" maxLength={60} />
            <button type="submit">{label('search')}</button>
          </form>
        )}
        {manage && section === 'economy' && (
          <button onClick={() => act({ op: 'reconcile' })}>{label('reconcile')}</button>
        )}
        {manage && section === 'questions' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              act({
                op: 'import',
                input: {
                  locale: data.get('locale') === 'en' ? 'en' : 'ar-EG',
                  data: String(data.get('csv')),
                },
              });
            }}
          >
            <select name="locale" aria-label={label('locale')}>
              {['ar-EG', 'en'].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
            <label>
              {label('csv')}
              <textarea name="csv" dir="auto" required />
            </label>
            <button type="submit">{label('import')}</button>
          </form>
        )}
        {(filter.cursor || filter.id || filter.search) && (
          <button onClick={() => set({ section })}>{label('back')}</button>
        )}
        {!rows.error && rows.data?.length === 0 && <p>{t.empty}</p>}
        {!rows.error && !session.error && (
          <div className="records">
            {rows.data?.map(({ key, value, id, detail }, index) => (
              <article key={id ?? index}>
                {key === 'review' && id && (
                  <ApprovalForm section={section} locale={locale} reviewId={id} />
                )}
                <strong>{label(key)}</strong>
                <h2>
                  <bdi>{typeof value === 'boolean' ? label(value ? 'yes' : 'no') : value}</bdi>
                </h2>
                {detail && <p dir="auto">{detail}</p>}
                {id && (
                  <small>
                    <bdi>{id}</bdi>
                  </small>
                )}
                {key === 'cases' && id && !filter.id && (
                  <button onClick={() => set({ section, id })}>{label('open')}</button>
                )}
                {manage && key === 'rooms' && id && (
                  <button onClick={() => act({ op: 'end', id })}>{label('end')}</button>
                )}
                {manage && key === 'questions' && id && (
                  <>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const data = new FormData(e.currentTarget);
                        try {
                          act({
                            op: 'translate',
                            id,
                            locale: data.get('locale') === 'ar-EG' ? 'ar-EG' : 'en',
                            content: JSON.parse(String(data.get('content'))),
                          });
                        } catch {
                          window.alert(t.retry);
                        }
                      }}
                    >
                      <select name="locale" aria-label={label('locale')}>
                        {['en', 'ar-EG'].map((l) => (
                          <option key={l}>{l}</option>
                        ))}
                      </select>
                      <label>
                        {label('csv')}
                        <textarea required name="content" dir="auto" />
                      </label>
                      <button type="submit">{label('translate')}</button>
                    </form>
                    <button onClick={() => act({ op: 'approve', id })}>{label('approve')}</button>
                  </>
                )}
                {manage && key === 'payments' && value === 'PAID' && id && (
                  <button onClick={() => act({ op: 'refund', id })}>{label('refund')}</button>
                )}
                {manage && key === 'campaigns' && id && (
                  <button onClick={() => act({ op: 'feature', id, active: !value })}>
                    {label('feature')}
                  </button>
                )}
                {manage && key === 'flags' && detail && (
                  <button onClick={() => act({ op: 'flag', key: detail, active: !value })}>
                    {label('flag')}
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
        {last && rows.data && rows.data.length >= 25 && (
          <button onClick={() => set({ ...filter, section, cursor: last })}>{label('next')}</button>
        )}
      </section>
    </>
  );
}
