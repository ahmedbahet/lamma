'use client';
import { useState } from 'react';
import type { SkillView } from '@lamma/validation';
import { gameCopy } from '@lamma/localization';
import { Button, Input } from '@lamma/ui';
export function SkillControls({
  view,
  slug,
  me,
  active,
  send,
  c,
}: {
  view: SkillView;
  slug: string;
  me: string;
  active: boolean;
  send: (action: object) => void;
  c: (typeof gameCopy)['en'];
}) {
  const [text, setText] = useState('');
  if ('board' in view)
    return (
      <>
        <p role="status">{view.turn ? c.yourTurn : c.otherTurn}</p>
        {slug === 'four-in-a-row' && (
          <div className="skill-grid" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
            {Array.from({ length: 7 }, (_, i) => (
              <Button
                key={i}
                aria-label={`${c.column} ${i + 1}`}
                disabled={!active || !view.turn || view.board[i] !== null}
                onClick={() => send({ column: i })}
              >
                ↓
              </Button>
            ))}
          </div>
        )}
        <div
          className="skill-grid"
          style={{ gridTemplateColumns: `repeat(${slug === 'xo' ? 3 : 7}, minmax(0, 1fr))` }}
        >
          {view.board.map((cell, i) => (
            <Button
              key={i}
              aria-label={`${c.cell} ${i + 1}`}
              aria-description={
                cell === null ? c.emptyCell : cell === me ? c.yourMark : c.otherMark
              }
              disabled={slug !== 'xo' || !active || !view.turn || cell !== null}
              onClick={() => send({ cell: i })}
            >
              {cell === null ? '·' : cell === me ? 'X' : 'O'}
            </Button>
          ))}
        </div>
      </>
    );
  if ('tiles' in view)
    return (
      <>
        <p role="status">{view.turn ? c.yourTurn : c.otherTurn}</p>
        <div className="skill-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
          {view.tiles.map((tile) => (
            <Button
              key={tile.id}
              aria-label={`${c.tile} ${tile.id + 1}`}
              aria-description={
                tile.value === null ? c.hiddenTile : `${c.tileValue} ${tile.value + 1}`
              }
              disabled={!active || !view.turn || view.pending || tile.value !== null}
              onClick={() => send({ op: 'flip', tile: tile.id })}
            >
              {tile.value === null ? '?' : tile.value + 1}
            </Button>
          ))}
        </div>
        {view.pending && (
          <Button disabled={!active || !view.turn} onClick={() => send({ op: 'continue' })}>
            {c.nextPair}
          </Button>
        )}
      </>
    );
  if ('letters' in view)
    return (
      <>
        <p>
          {c.letters}: <bdi>{view.letters}</bdi>
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (text.trim()) {
              send({ word: text });
            }
          }}
        >
          <Input
            value={text}
            onChange={(event) => setText(event.currentTarget.value)}
            aria-label={c.answerText}
            dir="auto"
            disabled={!active}
          />
          <Button type="submit" disabled={!active || !text.trim()}>
            {c.submitAnswer}
          </Button>
        </form>
        <p dir="auto">{view.words.join('، ')}</p>
      </>
    );
  return (
    <>
      <p role="status">{view.cue === null ? c.waitCue : c.respondCue}</p>
      {view.cue !== null && (
        <Button disabled={!active || view.responded} onClick={() => send({ op: 'respond' })}>
          {c.respondCue} {view.cue + 1}
        </Button>
      )}
    </>
  );
}
