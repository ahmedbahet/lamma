'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { dating } from '@lamma/api-client';
import { Button, Card } from '@lamma/ui';
import { blindPhrase, blindReport, type BlindDateInput } from '@lamma/validation';
import { clientId, useOnline } from '../messaging/common';
import { DatingFeedback, DatingRead, datingRoute, useDatingAction, useDatingCopy } from './common';
import { PersonCard } from './people';
import { Summary } from './settings';

type BlindView = Awaited<ReturnType<typeof dating.blindDate>>;
type BlindAction = BlindDateInput extends infer U
  ? U extends BlindDateInput
    ? Omit<U, 'sessionId' | 'requestId'>
    : never
  : never;

export function BlindDate() {
  const { c, number, labels, locale } = useDatingCopy();
  const online = useOnline();
  const [report, setReport] = useState<(typeof blindReport.options)[number]>('SAFETY');
  const cache = useQueryClient();
  const key = ['dating', 'blind-date'];
  const query = useQuery({
    queryKey: key,
    queryFn: dating.blindDate,
    refetchInterval: (q) =>
      ['PLAYING', 'QUEUED'].includes(q.state.data?.stage ?? '') ? 1500 : false,
  });
  const sync = (data: BlindView) => cache.setQueryData(key, data);
  const queue = useDatingAction(dating.queue, sync);
  const action = useDatingAction(dating.blindAction, sync);
  const state = query.data;
  const busy = !online || action.isPending || queue.isPending;
  const submit = (input: BlindAction) => {
    if (state && 'sessionId' in state)
      action.mutate({ ...input, sessionId: state.sessionId, requestId: clientId() });
  };
  return (
    <DatingRead query={query}>
      <div className="dating-stack">
        {(!state || state.stage === 'NONE' || state.stage === 'CLOSED') && (
          <Card>
            <div className="dating-stack">
              {state?.stage === 'CLOSED' && <p role="status">{c.ended}</p>}
              <Button disabled={busy} onClick={() => queue.mutate()}>
                {c.queue}
              </Button>
            </div>
          </Card>
        )}
        {state?.stage === 'QUEUED' && (
          <Card>
            <div className="dating-stack">
              <p role="status">{c.waiting}</p>
              <Button
                className="dating-secondary"
                disabled={busy}
                onClick={() => submit({ action: 'EXIT' })}
              >
                {c.exit}
              </Button>
            </div>
          </Card>
        )}
        {state?.stage === 'PLAYING' && (
          <Card>
            <div className="dating-stack">
              <h2>
                {state.turn === 0
                  ? c.intro
                  : state.turn === 4
                    ? c.reveal
                    : c.round + ' ' + number(state.turn)}
              </h2>
              {state.prompt && <p>{locale === 'en' ? state.prompt.en : state.prompt.ar}</p>}
              {state.summary && <Summary result={state.summary} />}
              <div className="dating-actions">
                {state.options.map((option) => (
                  <Button
                    className="dating-secondary"
                    key={option.id}
                    disabled={busy || !state.controls.includes('skip')}
                    onClick={() =>
                      submit({ action: 'CHOOSE', turn: state.turn, choice: option.id })
                    }
                  >
                    {locale === 'en' ? option.en : option.ar}
                  </Button>
                ))}
                {state.controls.map((choice) => (
                  <Button
                    key={choice}
                    disabled={busy}
                    onClick={() => submit({ action: 'CHOOSE', turn: state.turn, choice })}
                  >
                    {labels.choices[choice]}
                  </Button>
                ))}
                {state.controls.length === 0 && <p role="status">{c.awaiting}</p>}
              </div>
              {state.turn === 4 && (
                <div className="dating-stack">
                  <h3>{c.choices}</h3>
                  {state.messages.length > 0 && (
                    <ul className="dating-messages" aria-live="polite">
                      {state.messages.map((message) => (
                        <li key={message.id}>{labels.phrases[message.phrase]}</li>
                      ))}
                    </ul>
                  )}
                  <div className="dating-actions">
                    {blindPhrase.options.map((phrase) => (
                      <Button
                        key={phrase}
                        className="dating-secondary"
                        disabled={busy || state.messages.length >= 12}
                        onClick={() => submit({ action: 'SAY', phrase })}
                      >
                        {labels.phrases[phrase]}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Card>
        )}
        {state?.stage === 'REVEALED' && (
          <>
            <p role="status">{c.matchResult}</p>
            <PersonCard person={state.profile} />
            <Summary result={state.summary} />
            <Link className="dating-link" href={datingRoute('matches')}>
              {c.matches}
            </Link>
          </>
        )}
        {(state?.stage === 'PLAYING' || state?.stage === 'REVEALED') && (
          <div className="dating-actions">
            <Button
              className="dating-secondary"
              disabled={busy}
              onClick={() => submit({ action: 'EXIT' })}
            >
              {c.exit}
            </Button>
            <label>
              {c.reportReason}
              <select value={report} onChange={(e) => setReport(blindReport.parse(e.target.value))}>
                {blindReport.options.map((reason) => (
                  <option key={reason} value={reason}>
                    {labels.reports[reason]}
                  </option>
                ))}
              </select>
            </label>
            <Button
              className="dating-secondary"
              disabled={busy}
              onClick={() => submit({ action: 'REPORT', reason: report })}
            >
              {c.report}
            </Button>
          </div>
        )}
        <DatingFeedback
          pending={action.isPending || queue.isPending}
          error={action.error ?? queue.error}
          retry={() =>
            action.error && action.variables ? action.mutate(action.variables) : queue.mutate()
          }
        />
      </div>
    </DatingRead>
  );
}

export function DatingChat({ id }: { id: string }) {
  const { c, labels } = useDatingCopy();
  const online = useOnline();
  const [draft, setDraft] = useState('');
  const [before, setBefore] = useState<number>();
  const query = useQuery({
    queryKey: ['dating', 'chat', id, before],
    queryFn: () => dating.chat(id, before),
    refetchInterval: before ? false : 2000,
  });
  const consent = useDatingAction((enabled: boolean) => dating.chatConsent(id, enabled));
  const send = useDatingAction(
    (input: Parameters<typeof dating.send>[1]) => dating.send(id, input),
    () => {
      setDraft('');
      setBefore(undefined);
    },
  );
  const reporter = useDatingAction((input: Parameters<typeof dating.reportMessage>[1]) =>
    dating.reportMessage(id, input),
  );
  const [report, setReport] = useState<string>();
  const [reason, setReason] = useState<'spam' | 'harassment' | 'unsafe' | 'other'>('unsafe');
  const reasons = {
    spam: labels.reports.SPAM,
    harassment: labels.reports.HARASSMENT,
    unsafe: labels.reports.SAFETY,
    other: labels.reports.OTHER,
  };
  const busy = !online || consent.isPending || send.isPending || reporter.isPending;
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (draft.trim()) send.mutate({ clientId: clientId(), text: draft });
  }
  const messages = query.data?.messages;
  return (
    <DatingRead query={query}>
      <Card>
        <div className="dating-stack">
          {!messages && <p>{c.chatWait}</p>}
          <Button
            className="dating-secondary"
            disabled={busy}
            onClick={() => consent.mutate(!query.data?.consented)}
          >
            {query.data?.consented ? c.chatWithdraw : c.chatConsent}
          </Button>
          {messages && (
            <>
              {messages.items.length === 0 ? (
                <p>{c.empty}</p>
              ) : (
                <ul className="dating-messages" aria-live="polite">
                  {messages.items.map((message) => (
                    <li key={message.id}>
                      <div className="dating-stack">
                        <strong>
                          <bdi>{message.senderName}</bdi>
                        </strong>
                        <p dir="auto" className="dating-detail">
                          {message.text}
                        </p>
                        {!message.clientId && !message.deleted && (
                          <Button
                            className="dating-secondary"
                            disabled={busy}
                            onClick={() => setReport(message.id)}
                          >
                            {c.report}
                          </Button>
                        )}
                        {report === message.id && (
                          <div className="dating-actions">
                            <label>
                              {c.reportReason}
                              <select
                                value={reason}
                                onChange={(e) => setReason(e.target.value as keyof typeof reasons)}
                              >
                                {Object.entries(reasons).map(([key, title]) => (
                                  <option key={key} value={key}>
                                    {title}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <Button
                              disabled={busy}
                              onClick={() =>
                                reporter.mutate(
                                  { messageId: message.id, reason },
                                  { onSuccess: () => setReport(undefined) },
                                )
                              }
                            >
                              {c.report}
                            </Button>
                            <Button
                              className="dating-secondary"
                              onClick={() => setReport(undefined)}
                            >
                              {c.cancel}
                            </Button>
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <div className="dating-actions">
                {messages.earlierCursor && (
                  <Button
                    className="dating-secondary"
                    disabled={busy}
                    onClick={() => setBefore(messages.earlierCursor ?? undefined)}
                  >
                    {c.more}
                  </Button>
                )}
                {before && (
                  <Button className="dating-secondary" onClick={() => setBefore(undefined)}>
                    {c.chat}
                  </Button>
                )}
              </div>
              <form className="dating-form" onSubmit={submit}>
                <label>
                  {c.message}
                  <textarea
                    dir="auto"
                    rows={2}
                    maxLength={4000}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                  />
                </label>
                <Button type="submit" disabled={busy || !draft.trim()}>
                  {c.send}
                </Button>
              </form>
            </>
          )}
          <DatingFeedback
            pending={consent.isPending || send.isPending || reporter.isPending}
            error={consent.error ?? send.error ?? reporter.error}
            saved={consent.isSuccess || send.isSuccess || reporter.isSuccess}
            retry={() =>
              send.error && send.variables
                ? send.mutate(send.variables)
                : consent.error && consent.variables !== undefined
                  ? consent.mutate(consent.variables)
                  : reporter.variables && reporter.mutate(reporter.variables)
            }
          />
        </div>
      </Card>
    </DatingRead>
  );
}
