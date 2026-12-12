import { useState } from 'react';
import { gameCopy } from '@lamma/localization';
import type { ImpostorView } from '@lamma/validation';
import { Button, Input } from '@lamma/ui';

export function ImpostorControls({
  view,
  locale,
  active,
  send,
}: {
  view: ImpostorView['impostor'];
  locale: keyof typeof gameCopy;
  active: boolean;
  send: (intent: object) => void;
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
          {[...view.clues, ...view.remarks].map(({ seat, text: entry }, i) => (
            <li key={i}>
              {c.player} {seat} <bdi>{entry}</bdi>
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
