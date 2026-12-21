import { useState } from 'react';
import dynamic from 'next/dynamic';
import { chatCopy, gameCopy } from '@lamma/localization';
import { reportReason, type DrawingView } from '@lamma/validation';
import { Button, Input } from '@lamma/ui';

const Canvas = dynamic(() => import('./canvas'), { ssr: false });

export function DrawingControls({
  view,
  locale,
  active,
  pending,
  send,
}: {
  view: DrawingView['drawing'];
  locale: keyof typeof gameCopy;
  active: boolean;
  pending: boolean;
  send: (intent: object) => void;
}) {
  const c = gameCopy[locale];
  const [guess, setGuess] = useState('');
  const [reason, setReason] = useState<(typeof reportReason.options)[number]>('other');
  return (
    <>
      <p>{c.drawingGame}</p>
      {view.word && <h2>{locale === 'en' ? view.word.en : view.word.ar}</h2>}
      <Canvas
        batches={view.batches}
        editable={view.drawer && active}
        label={c.drawingCanvas}
        send={(intent) => {
          if (!pending) send(intent);
        }}
      />
      {!view.drawer && !view.solved && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (active && !pending && guess.trim()) send({ kind: 'guess', text: guess });
          }}
        >
          <label>
            {c.drawingGuess}
            <Input
              dir="auto"
              maxLength={80}
              value={guess}
              onChange={(event) => setGuess(event.target.value)}
            />
          </label>
          <Button type="submit" disabled={!active || pending || !guess.trim()}>
            {c.drawingGuess}
          </Button>
        </form>
      )}
      {view.solved && <p role="status">{c.drawingSolved}</p>}
      {!view.drawer && view.batches.length > 0 && !view.reported && (
        <div>
          <label>{chatCopy[locale].reportReason}
            <select value={reason} onChange={(event) => setReason(reportReason.parse(event.target.value))}>
              {reportReason.options.map((value) => <option key={value} value={value}>{chatCopy[locale][value]}</option>)}
            </select>
          </label>
          <Button disabled={!active || pending} onClick={() => send({ kind: 'report', reason })}>
            {c.drawingReport}
          </Button>
        </div>
      )}
      {view.reported && <p role="status">{c.drawingReported}</p>}
    </>
  );
}
