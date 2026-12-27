'use client';
import { useEffect, useState, useContext, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { gameEvents as e } from '@lamma/event-contracts';
import {
  gameDelivery,
  gameSubmit,
  gameReconnect,
  gameReportStatusRequest,
  gameReportStatus,
  reportReason,
  type VisibleSubmission,
  partyView,
  impostorView,
  drawingView,
  challengeView,
  type ChallengeView,
  type DrawingView,
  type ImpostorView,
  skillView,
  type SkillView,
  type PartyView,
  type RoomView,
} from '@lamma/validation';
import { gameCopy, load } from '@lamma/localization';
import { Card, Button, Input } from '@lamma/ui';
import { LocaleContext } from '../shell';
import { useGameSocket } from '../realtime/provider';
import { SimilaritySummary } from './similarity';
import { DrawingControls } from './drawing';
import { ImpostorControls } from './impostor';
import { SkillControls } from './skill';
import { ReportSubmission } from './report-submission';
export function uuid() {
  const time = Date.now().toString(16).padStart(12, '0'),
    id = crypto.randomUUID();
  return time.slice(0, 8) + '-' + time.slice(8) + '-7' + id.slice(15);
}
function envelope(eventType: string, aggregateId: string, payload: object) {
  return {
    eventType,
    aggregateId,
    eventId: uuid(),
    correlationId: uuid(),
    schemaVersion: 1,
    occurredAt: new Date().toISOString(),
    payload,
  };
}
type Snapshot = {
  view: PartyView | SkillView | ImpostorView | DrawingView | ChallengeView;
  round: number;
  phase: string;
  deadline: number | null;
  stateVersion: number;
};
export function Play({ room }: { room: RoomView }) {
  const locale = useContext(LocaleContext),
    c = gameCopy[locale],
    { t } = load(locale),
    router = useRouter();
  const socket = useGameSocket(),
    id = room.matchId!,
    me = room.memberId;
  const [frame, setFrame] = useState<Snapshot>(),
    [now, setNow] = useState(0),
    [pending, setPending] = useState<number>(),
    [text, setText] = useState(''),
    [bluffFailed, setBluffFailed] = useState(false),
    [skillFailed, setSkillFailed] = useState(false),
    [drawingPending, setDrawingPending] = useState(false),
    [offline, setOffline] = useState(false),
    [reportState, setReportState] = useState<{ id: string; round: number; status: 'pending' | 'recorded' | 'not_recorded' }>();
  const bluffSubmission = useRef<string | null>(null);
  const skillSubmission = useRef<string | null>(null);
  const drawingSubmission = useRef<{
    event: ReturnType<typeof gameSubmit.parse>;
    round: number;
  } | null>(null);
  const reportRef = useRef(reportState);
  reportRef.current = reportState;
  useEffect(() => {
    if (!socket) return;
    let disconnected = false;
    let recoveryId: string | undefined;
    const sync = () => {
      setOffline(!socket.connected);
      if (!socket.connected) setFrame(undefined);
      if (!socket.connected) return;
      const request = gameReconnect.parse(envelope(e.reconnect, id, {
        stateVersion: 0,
        ...(disconnected && { recovering: true }),
      }));
      if (disconnected) recoveryId = request.eventId;
      disconnected = false;
      socket.emit(e.reconnect, request);
    };
    const onDisconnect = () => {
      disconnected = true;
      recoveryId = undefined;
      sync();
    };
    const receive = (name: string, raw: unknown, confirm?: unknown) => {
      const parsed = gameDelivery.safeParse(raw);
      if (!parsed.success || parsed.data.aggregateId !== id || name !== parsed.data.eventType)
        return;
      const p = parsed.data.payload;
      if (p.scope !== 'match') return;
      const waiting = reportRef.current;
      if (waiting?.status === 'pending' && p.phase !== 'ROUND_ACTIVE' && socket.connected)
        socket.emit(e.reportStatusRequest, gameReportStatusRequest.parse(
          envelope(e.reportStatusRequest, id, { reportId: waiting.id, round: waiting.round }),
        ));
      if (p.actionId && p.actionId === bluffSubmission.current) {
        bluffSubmission.current = null;
        setBluffFailed(false);
        setText('');
      }
      if (p.actionId && p.actionId === skillSubmission.current) {
        skillSubmission.current = null;
        setSkillFailed(false);
      }
      if (p.actionId && p.actionId === drawingSubmission.current?.event.eventId) {
        drawingSubmission.current = null;
        setDrawingPending(false);
        setSkillFailed(false);
      }
      if (p.phase === 'RESULTS_PERSISTED') {
        router.replace('/results/' + id);
        return;
      }
      const v =
        room.slug === 'egyptian-challenge'
          ? challengeView.safeParse(p.view)
          : room.slug === 'draw-and-guess'
            ? drawingView.safeParse(p.view)
            : room.slug === 'secret-impostor'
              ? impostorView.safeParse(p.view)
              : ['xo', 'four-in-a-row', 'memory-match', 'word-challenge', 'quick-reflex'].includes(
                    room.slug,
                  )
                ? skillView.safeParse(p.view)
                : partyView.safeParse(p.view);
      if (v.success) {
        setFrame((last) =>
          last && last.stateVersion >= p.stateVersion ? last : { ...p, view: v.data },
        );
        if (recoveryId && parsed.data.correlationId === recoveryId && typeof confirm === 'function') {
          recoveryId = undefined;
          confirm();
        }
      }
    };
    const receiveReport = (raw: unknown) => {
      const parsed = gameReportStatus.safeParse(raw);
      if (!parsed.success || parsed.data.aggregateId !== id) return;
      setReportState((current) => current?.status === 'pending' && current.id === parsed.data.payload.reportId && parsed.data.payload.status !== 'pending'
        ? { ...current, status: parsed.data.payload.status } : current);
    };
    socket.onAny(receive);
    socket.on(e.reportStatus, receiveReport);
    socket.on('connect', sync);
    socket.on('disconnect', onDisconnect);
    sync();
    const timer = setInterval(() => setNow(Date.now()), 250),
      retry = setInterval(sync, 2500);
    return () => {
      clearInterval(timer);
      clearInterval(retry);
      socket.offAny(receive);
      socket.off(e.reportStatus, receiveReport);
      socket.off('connect', sync);
      socket.off('disconnect', onDisconnect);
    };
  }, [socket, id, router, room.slug]);
  useEffect(() => {
    if (!socket || !reportState || reportState.status !== 'pending') return;
    const poll = () => {
      if (socket.connected) socket.emit(e.reportStatusRequest, gameReportStatusRequest.parse(
        envelope(e.reportStatusRequest, id, { reportId: reportState.id, round: reportState.round }),
      ));
    };
    poll();
    const timer = setInterval(poll, 2000);
    return () => clearInterval(timer);
  }, [socket, id, reportState]);
  useEffect(() => {
    const submission = drawingSubmission.current;
    if (!submission || !frame) return;
    if (frame.round !== submission.round || frame.phase !== 'ROUND_ACTIVE') {
      drawingSubmission.current = null;
      setDrawingPending(false);
      return;
    }
    // A stroke can advance the match while a report or guess is in flight.
    // Reuse the action ID so an accepted command cannot count twice.
    if (!socket?.connected || frame.stateVersion <= submission.event.payload.stateVersion) return;
    const event = {
      ...submission.event,
      payload: { ...submission.event.payload, stateVersion: frame.stateVersion },
    };
    drawingSubmission.current = { ...submission, event };
    socket.emit(e.submit, event);
  }, [frame, socket]);
  if (offline) return <p role="status">{t('offline')}</p>;
  if (!frame) return <p role="status">{c.loading}</p>;
  const { view, round, phase, deadline, stateVersion } = frame;
  const challenge = 'challenge' in view ? view.challenge : undefined;
  const v = 'challenge' in view ? { ...view.challenge.view, scores: view.scores } : view;
  const activeGame = challenge?.slug ?? room.slug;
  const report = (submission: VisibleSubmission, reason: (typeof reportReason.options)[number]) => {
    if (!socket?.connected || reportState?.status === 'pending') return;
    const event = gameSubmit.parse(envelope(e.submit, id, {
      action: { kind: 'report_submission', submission, reason }, stateVersion,
    }));
    setReportState({ id: event.eventId, round, status: 'pending' });
    socket.emit(e.submit, event);
  };
  const reportFeedback = reportState && <p role="status">{
    reportState.status === 'pending' ? c.reportPending : reportState.status === 'recorded' ? c.reportSaved : c.reportNotSaved
  }</p>;
  const send = (action: object) => {
    if (!socket?.connected) return;
    const event = gameSubmit.parse(envelope(e.submit, id, { action, stateVersion }));
    if ('drawing' in v && 'kind' in action && action.kind !== 'stroke') {
      if (drawingSubmission.current) return;
      drawingSubmission.current = { event, round };
      setDrawingPending(true);
      setSkillFailed(false);
      socket.emit(e.submit, event);
      setTimeout(() => {
        if (drawingSubmission.current?.event.eventId !== event.eventId) return;
        drawingSubmission.current = null;
        setDrawingPending(false);
        setSkillFailed(true);
      }, 5000);
      return;
    }
    setPending(stateVersion);
    const sendingBluff = 'bluff' in v && v.bluff?.stage === 'bluff' && 'text' in action;
    if (sendingBluff) {
      bluffSubmission.current = event.eventId;
      setBluffFailed(false);
    }
    const sendingSkill =
      'impostor' in v || 'board' in v || 'tiles' in v || 'letters' in v || 'cue' in v;
    if (sendingSkill) {
      skillSubmission.current = event.eventId;
      setSkillFailed(false);
    }
    socket.emit(e.submit, event);
    setTimeout(
      () => {
        setPending((p) => (p === stateVersion ? undefined : p));
        if (skillSubmission.current === event.eventId) {
          skillSubmission.current = null;
          setSkillFailed(true);
        }
        if (bluffSubmission.current === event.eventId) {
          bluffSubmission.current = null;
          setBluffFailed(true);
        }
      },
      sendingBluff || sendingSkill ? 2500 : 1200,
    );
  };
  if ('drawing' in v)
    return (
      <Card
        data-testid="match"
        data-round={round}
        data-deadline={deadline}
        data-me={me}
        data-version={stateVersion}
      >
        <p aria-live="polite">
          {v.scores[me]} {c.points}
        </p>
        {phase === 'ROUND_ACTIVE' && (
          <span role="timer">{Math.ceil(Math.max(0, (deadline ?? 0) - now) / 1000)}</span>
        )}
        {skillFailed && <p role="alert">{c.skillRejected}</p>}
        {reportFeedback}
        <DrawingControls
          key={round}
          view={v.drawing}
          locale={locale}
          active={phase === 'ROUND_ACTIVE'}
          pending={drawingPending || pending === stateVersion}
          send={send}
        />
      </Card>
    );
  if ('impostor' in v)
    return (
      <Card
        data-testid="match"
        data-round={round}
        data-deadline={deadline}
        data-me={me}
        data-version={stateVersion}
      >
        <p aria-live="polite">
          {v.scores[me]} {c.points}
        </p>
        {skillFailed && <p role="alert">{c.skillRejected}</p>}
        {reportFeedback}
        {phase === 'ROUND_ACTIVE' && (
          <span role="timer">{Math.ceil(Math.max(0, (deadline ?? 0) - now) / 1000)}</span>
        )}
        <ImpostorControls
          key={round + v.impostor.stage}
          view={v.impostor}
          locale={locale}
          active={phase === 'ROUND_ACTIVE' && pending !== stateVersion}
          send={send}
          ownSeat={v.impostor.ownSeat ?? [...room.members].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0).findIndex((member) => member.id === me) + 1}
          reportDisabled={reportState?.status === 'pending'}
          report={report}
        />
      </Card>
    );
  if ('board' in v || 'tiles' in v || 'letters' in v || 'cue' in v)
    return (
      <Card
        data-testid="match"
        data-round={round}
        data-deadline={deadline}
        data-me={me}
        data-version={stateVersion}
      >
        {'scores' in v && (
          <p aria-live="polite">
            {v.scores[me]} {c.points}
          </p>
        )}
        {skillFailed && <p role="alert">{c.skillRejected}</p>}
        <SkillControls
          view={v}
          slug={activeGame}
          me={me}
          c={c}
          active={phase === 'ROUND_ACTIVE' && pending !== stateVersion}
          send={send}
        />
      </Card>
    );
  const active = phase === 'ROUND_ACTIVE',
    remaining = Math.max(0, Math.min(room.settings.timerMs, (deadline ?? 0) - now));
  const locked = !active || v.answered || pending === stateVersion || !remaining;
  const actionsLocked = !active || pending === stateVersion || !remaining;
  const options = v.bluff?.options ?? v.options;
  const chosen = options?.find((option) => option.id === v.correct);
  return (
    <Card
      data-testid="match"
      data-round={round}
      data-deadline={deadline}
      data-me={me}
      data-version={stateVersion}
      data-score={v.scores[me]}
    >
      {challenge && <p>{c[challenge.slug]}</p>}
      <div className="row">
        <strong>
          {c.round} {round} / {room.settings.rounds}
        </strong>
        {!v.social && (
          <span aria-live="polite">
            {v.scores[me]} {c.points}
          </span>
        )}
      </div>
      {reportFeedback}
      {active && (
        <>
          <progress value={remaining} max={room.settings.timerMs} aria-label={c.round} />
          <span role="timer">{Math.ceil(remaining / 1000)}</span>
        </>
      )}
      {phase === 'COUNTDOWN' ? (
        <h2>{c.next}</h2>
      ) : (
        <>
          {v.subject && (
            <p className="highlight">
              {v.subject === me
                ? c.mine
                : c.predict +
                  ' ' +
                  c.player +
                  ' ' +
                  (room.members.findIndex((m) => m.id === v.subject) + 1)}
            </p>
          )}
          <h2>
            {(locale === 'en' ? v.en : v.ar) ||
              (v.social?.message ? c[v.social.message] : c.pickPrompt)}
          </h2>
          {v.social?.message && (v.ar || v.en) && <p>{c[v.social.message]}</p>}
          {v.social?.message === 'leftPoll' && (
            <Link className="button" href="/games">
              {t('games')}
            </Link>
          )}
          {v.social?.summary && <SimilaritySummary summary={v.social.summary} />}
          {v.bluff?.stage === 'bluff' && <p>{c.bluffWrite}</p>}
          {v.bluff?.stage === 'vote' && <p>{c.bluffVote}</p>}
          <div className="choices">
            {v.social?.controls.map((option) => (
              <Button key={option} disabled={actionsLocked} onClick={() => send({ option })}>
                {c[option]}
              </Button>
            ))}
            {v.social?.options?.map((option) => (
              <Button
                key={option.id}
                data-poll-choice={option.id}
                data-seat={option.seat ? option.id : undefined}
                disabled={locked}
                onClick={() => send({ option: option.id })}
              >
                <bdi>
                  {option.seat
                    ? (room.members.find((member) => member.id === option.id)?.nickname ??
                      c.player + ' ' + option.seat)
                    : locale === 'en'
                      ? option.en
                      : option.ar}
                </bdi>
                {option.votes !== undefined && (
                  <span>
                    {' '}
                    · {c.votes} {option.votes}
                  </span>
                )}
              </Button>
            ))}
            {options?.map((o) => (
              <div key={o.id}>
              <Button
                className={v.correct === o.id ? 'answer' : ''}
                disabled={locked || ('disabled' in o && o.disabled === true)}
                onClick={() => send({ option: o.id })}
              >
                <bdi>{o.label}</bdi>
              </Button>
              {v.bluff?.stage === 'vote' && !('disabled' in o && o.disabled) && (
                <ReportSubmission locale={locale} submission={{ kind: 'bluff', optionId: o.id }}
                  disabled={!active || reportState?.status === 'pending'} send={report} />
              )}
              </div>
            ))}
          </div>
          {!v.social && (!options || v.bluff?.stage === 'bluff') && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (text.trim()) {
                  send({ text });
                  if (!v.bluff) setText('');
                }
              }}
            >
              <Input
                aria-label={c.answerText}
                value={text}
                onChange={(event) => setText(event.currentTarget.value)}
                maxLength={v.bluff ? 120 : 200}
                disabled={locked}
                dir="auto"
              />
              <Button type="submit" disabled={locked || !text.trim()}>
                {c.submitAnswer}
              </Button>
              {v.bluff && bluffFailed && !v.answered && active && (
                <p role="alert">{c.bluffRejected}</p>
              )}
            </form>
          )}
          {activeGame === 'riddles' && active && !v.hint && (
            <Button disabled={locked} onClick={() => send({ hint: true })}>
              {c.hint}
            </Button>
          )}
          {v.hint && <p>{locale === 'en' ? v.hint.en : v.hint.ar}</p>}
          {v.subject && active && (
            <button disabled={locked} onClick={() => send({ skip: true })}>
              {c.skip}
            </button>
          )}
          <p role="status">
            {v.correct === null
              ? c.skip
              : v.correct
                ? c.correct + ' · ' + (chosen?.label ?? v.correct)
                : v.answered
                  ? c.saved
                  : ''}
          </p>
        </>
      )}
    </Card>
  );
}
