import { useState } from 'react';
import { gameCopy } from '@lamma/localization';
import { reportReason, type ImpostorView, type VisibleSubmission } from '@lamma/validation';
import { Button, Input } from '@lamma/ui';
import { ReportSubmission } from './report-submission';

export function ImpostorControls({
  view,
  locale,
  active,
  send,
  ownSeat,
  reportDisabled,
  report,
}: {
  view: ImpostorView['impostor'];
  locale: keyof typeof gameCopy;
  active: boolean;
  send: (intent: object) => void;
  ownSeat: number;
  reportDisabled: boolean;
  report: (submission: VisibleSubmission, reason: (typeof reportReason.options)[number]) => void;
}) {
  const c = gameCopy[locale];
  const [text, setText] = useState('');
  const line = view.word ?? view.category;
  const stage = view.stage;
  const locked = !active || view.answered;
  return (
    <>
      <h2>{view.role === 'impostor' ? c.impostorRole : c.crewRole}</h2>
      <p>{locale === 'en' ? line.en : line.ar}</p>
      <h3 aria-live="polite">{c.impostorStages[stage]}</h3>
      {(stage === 'discussion' || stage === 'vote') && (
        <ul>
          {[...view.clues.map((entry) => ({ ...entry, kind: 'clue' as const })), ...view.remarks.map((entry) => ({ ...entry, kind: 'remark' as const }))].map(({ seat, text: entry, kind }) => (
            <li key={kind + seat}>
              {c.player} {seat} <bdi>{entry}</bdi>
              {seat !== ownSeat && <ReportSubmission locale={locale} submission={{ kind, seat }} disabled={!active || reportDisabled} send={report} />}
            </li>
          ))}
        </ul>
      )}
      {!view.answered && (stage === 'clue' || stage === 'discussion' || stage === 'guess') && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!locked && text.trim()) send({ kind: stage, text });
          }}
        >
          <label>
            {c.impostorStages[stage]}
            <Input
              dir="auto"
              maxLength={80}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <Button type="submit" disabled={locked || !text.trim()}>
            {c.impostorStages[stage]}
          </Button>
        </form>
      )}
      {!view.answered &&
        view.candidates.map((seat) => (
          <Button key={seat} disabled={locked} onClick={() => send({ kind: 'vote', seat })}>
            {c.player} {seat}
          </Button>
        ))}
    </>
  );
}
