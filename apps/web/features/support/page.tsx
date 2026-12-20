'use client';

import { useContext, useState } from 'react';
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { support } from '@lamma/api-client';
import { load, normalizeArabic, supportCopy } from '@lamma/localization';
import { Button, Card, EmptyState, ErrorState, Input, Skeleton, Toast } from '@lamma/ui';
import { supportCreate, supportReply, moderationAppealInput, type SupportCreate, type SupportReply } from '@lamma/validation';
import { LocaleContext } from '../shell';
import { clientId, useOnline } from '../messaging/common';
import { uploadImage } from '../profile/upload-image';

function useCopy() {
  const locale = useContext(LocaleContext);
  return { c: supportCopy[locale], t: load(locale).t };
}

export function SupportPage() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  return <QueryClientProvider client={client}><SupportCenter /></QueryClientProvider>;
}

function HelpArticles() {
  const { c } = useCopy();
  const [search, setSearch] = useState('');
  const normalize = (value: string) => normalizeArabic(value.trim().toLowerCase());
  const articles = c.articles.filter((article) => normalize(article.join(' ')).includes(normalize(search)));
  return <Card>
    <h2>{c.help}</h2>
    <label>{c.search}<Input value={search} onChange={(event) => setSearch(event.target.value)} /></label>
    {articles.length ? articles.map(([title, body]) => <details key={title}>
      <summary className="flex min-h-11 items-center">{title}</summary><p>{body}</p>
    </details>) : <EmptyState>{c.empty}</EmptyState>}
  </Card>;
}

function SupportCenter() {
  const { c, t } = useCopy();
  const online = useOnline();
  const [selected, select] = useState<string>();
  const [cursor, setCursor] = useState<string>();
  const tickets = useQuery({ queryKey: ['support', 'tickets', cursor], queryFn: () => support.tickets(cursor) });
  return <>
    <h1>{c.title}</h1>
    {!online && <p role="status">{t('offline')}</p>}
    <HelpArticles />
    {selected ? <Ticket key={selected} id={selected} back={() => select(undefined)} /> : <>
      <Card><h2>{c.newTicket}</h2><TicketForm onSaved={select} /></Card>
      <Card><h2>{c.tickets}</h2>
        {tickets.isPending && <Skeleton label={t('loading')} />}
        {tickets.error && <ErrorState label={t('retry')} retry={() => void tickets.refetch()}>{t('error')}</ErrorState>}
        {tickets.data?.items.length === 0 && <EmptyState>{c.empty}</EmptyState>}
        {tickets.data?.items.map((ticket) => <p key={ticket.id}>
          <Button onClick={() => select(ticket.id)}><bdi>{ticket.subject}</bdi></Button> {c.statuses[ticket.status]}
        </p>)}
        {tickets.data?.nextCursor && <Button onClick={() => setCursor(tickets.data!.nextCursor!)}>{c.more}</Button>}
      </Card>
    </>}
    <Appeals />
  </>;
}

function Ticket({ id, back }: { id: string; back: () => void }) {
  const { c, t } = useCopy();
  const [cursor, setCursor] = useState<string>();
  const ticket = useQuery({ queryKey: ['support', 'ticket', id, cursor], queryFn: () => support.ticket(id, cursor) });
  return <Card>
    <Button onClick={back}>{c.back}</Button>
    {ticket.isPending && <Skeleton label={t('loading')} />}
    {ticket.error && <ErrorState label={t('retry')} retry={() => void ticket.refetch()}>
      {ticket.error.message === 'NOT_FOUND' ? t('denied') : t('error')}
    </ErrorState>}
    {ticket.data && <>
      <h2 dir="auto">{ticket.data.subject}</h2><p>{c.statuses[ticket.data.status]}</p>
      {ticket.data.nextCursor && <Button onClick={() => setCursor(ticket.data!.nextCursor!)}>{c.older}</Button>}
      {ticket.data.messages.map((message) => <div key={message.id}>
        <strong>{message.fromSupport ? c.agent : c.account}</strong>
        <p dir="auto">{message.body}</p>
        {message.attachmentIds.map((asset) => <Attachment key={asset} ticket={id} asset={asset} />)}
      </div>)}
      {ticket.data.status !== 'RESOLVED' && <TicketForm ticketId={id} onSaved={() => setCursor(undefined)} />}
    </>}
  </Card>;
}

function Attachment({ ticket, asset }: { ticket: string; asset: string }) {
  const { c, t } = useCopy();
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const link = useQuery({
    queryKey: ['support', 'attachment', ticket, asset],
    queryFn: () => support.attachment(ticket, asset),
    enabled: open && online,
    refetchInterval: open ? 90_000 : false,
  });
  if (link.data) return <a className="flex min-h-11 items-center underline"
    href={link.data.url} target="_blank" rel="noopener noreferrer">{c.openImage}</a>;
  if (link.error) return <ErrorState label={t('retry')} retry={() => void link.refetch()}>{t('error')}</ErrorState>;
  return <Button type="button" disabled={!online || link.isFetching} onClick={() => setOpen(true)}>
    {link.isFetching ? t('loading') : c.openImage}
  </Button>;
}

type Fields = { category: SupportCreate['category']; subject: string; body: string; orderId: string };
function TicketForm({ ticketId, onSaved }: { ticketId?: string; onSaved: (id: string) => void }) {
  const { c, t } = useCopy();
  const online = useOnline();
  const client = useQueryClient();
  const [attachmentIds, setAttachments] = useState<string[]>([]);
  const [invalid, setInvalid] = useState(false);
  const { register, watch, handleSubmit, reset } = useForm<Fields>({
    defaultValues: { category: 'ACCOUNT', subject: '', body: '', orderId: '' },
  });
  const category = watch('category');
  const upload = useMutation({
    mutationFn: (files: File[]) => Promise.all(files.map((file) => uploadImage(file))),
    onSuccess: setAttachments,
  });
  const save = useMutation({
    mutationFn: (input: SupportCreate | SupportReply) =>
      'category' in input ? support.create(input) : support.reply(ticketId!, input),
    onSuccess: ({ id }) => {
      reset();
      setAttachments([]);
      void client.invalidateQueries({ queryKey: ['support'] });
      onSaved(id);
    },
  });
  const busy = !online || upload.isPending || save.isPending;
  return <form onSubmit={handleSubmit((values) => {
    const reply = { requestId: clientId(), body: values.body, attachmentIds };
    const result = ticketId ? supportReply.safeParse(reply) : supportCreate.safeParse({
      ...reply, subject: values.subject, category: values.category,
      orderId: values.category === 'PAYMENT_DISPUTE' ? values.orderId : null,
    });
    setInvalid(!result.success);
    if (result.success && !busy) {
      const previous = save.variables;
      const current = result.data;
      const matching = previous && JSON.stringify({ ...previous, requestId: current.requestId }) === JSON.stringify(current);
      save.mutate(matching ? previous : current);
    }
  })}>
    {!ticketId && <>
      <label>{c.category}<select className="min-h-11" {...register('category')}>
        {Object.entries(c.categories).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select></label>
      <label>{c.subject}<Input dir="auto" required maxLength={120} {...register('subject')} /></label>
      {category === 'PAYMENT_DISPUTE' && <label>{c.order}<Input dir="ltr" required {...register('orderId')} /></label>}
    </>}
    <label>{c.body}<textarea dir="auto" required maxLength={3000} {...register('body')} /></label>
    <label>{c.attach}<Input type="file" accept="image/*" multiple disabled={busy} onChange={(event) => {
      const files = Array.from(event.target.files ?? []);
      event.target.value = '';
      if (files.length > 3) { setInvalid(true); return; }
      if (files.length) { setInvalid(false); upload.mutate(files); }
    }} /></label>
    {upload.isPending && <p role="status">{c.uploading}</p>}
    {(!!attachmentIds.length || upload.error) && <Button type="button" onClick={() => {
      setAttachments([]);
      upload.reset();
    }} disabled={busy}>
      {c.clear} ({attachmentIds.length})
    </Button>}
    {invalid && <p role="alert">{t('p.invalid')}</p>}
    {upload.error && <ErrorState label={t('retry')} retry={() => {
      if (online && upload.variables) upload.mutate(upload.variables);
    }}>{t('error')}</ErrorState>}
    {save.error && <ErrorState label={t('retry')} retry={() => {
      if (online && save.variables) save.mutate(save.variables);
    }}>{t('error')}</ErrorState>}
    {save.isSuccess && <Toast>{c.saved}</Toast>}
    <Button type="submit" disabled={busy || !!upload.error}>{ticketId ? c.reply : c.send}</Button>
  </form>;
}

function Appeals() {
  const { c, t } = useCopy();
  const [cursor, setCursor] = useState<string>();
  const decisions = useQuery({ queryKey: ['support', 'decisions', cursor], queryFn: () => support.decisions(cursor) });
  return <Card><h2>{c.appeals}</h2>
    {decisions.isPending && <Skeleton label={t('loading')} />}
    {decisions.error && <ErrorState label={t('retry')} retry={() => void decisions.refetch()}>{t('error')}</ErrorState>}
    {decisions.data?.items.length === 0 && <EmptyState>{c.empty}</EmptyState>}
    {decisions.data?.items.map((decision) => <div key={decision.id}>
      <p>{c.outcomes[decision.outcome]} <bdi>{decision.policyCode}</bdi></p>
      {decision.appealed ? <p>{c.appealed}</p> : decision.outcome !== 'OVERTURN' && <AppealForm id={decision.id} />}
    </div>)}
    {decisions.data?.nextCursor && <Button onClick={() => setCursor(decisions.data!.nextCursor!)}>{c.more}</Button>}
  </Card>;
}

function AppealForm({ id }: { id: string }) {
  const { c, t } = useCopy();
  const online = useOnline();
  const client = useQueryClient();
  const { register, handleSubmit } = useForm<{ reason: string }>();
  const appeal = useMutation({
    mutationFn: (input: Parameters<typeof support.appeal>[1]) => support.appeal(id, input),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['support', 'decisions'] }),
  });
  return <form onSubmit={handleSubmit(({ reason }) => {
    const result = moderationAppealInput.safeParse({ reason, requestId: clientId() });
    if (result.success && online) appeal.mutate(result.data);
  })}>
    <label>{c.body}<textarea dir="auto" required maxLength={1000} {...register('reason')} /></label>
    {appeal.error && <ErrorState label={t('retry')} retry={() => {
      if (online && appeal.variables) appeal.mutate(appeal.variables);
    }}>{t('error')}</ErrorState>}
    <Button type="submit" disabled={!online || appeal.isPending || appeal.isSuccess}>{c.appeal}</Button>
  </form>;
}
