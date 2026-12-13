'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button } from '@lamma/ui';
import { type StoryDrawing } from '@lamma/validation';
import { useStoryCopy } from './common';

type Point = StoryDrawing[number][number];
const clamp = (value: number) => Math.max(0, Math.min(1000, Math.round(value)));

export function StoryDrawingCanvas({
  drawing,
  edit,
}: {
  drawing: StoryDrawing;
  edit?: React.Dispatch<React.SetStateAction<StoryDrawing>>;
}) {
  const c = useStoryCopy();
  const canvas = useRef<HTMLCanvasElement>(null);
  const pointer = useRef<number | null>(null);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [pen, setPen] = useState(false);
  const width = 480,
    height = 320;
  const point = (event: PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return [
      clamp(((event.clientX - box.left) * 1000) / box.width),
      clamp(((event.clientY - box.top) * 1000) / box.height),
    ] as Point;
  };
  function stroke(p: Point) {
    edit?.((lines) => (lines.length < 24 ? [...lines, [p]] : lines));
  }
  function mark(p: Point) {
    edit?.((lines) => {
      const last = lines.at(-1);
      if (!last || last.length >= 120) return lines;
      return [...lines.slice(0, -1), [...last, p]];
    });
  }
  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext('2d');
    if (!node || !ctx) return;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = ctx.strokeStyle = getComputedStyle(node).getPropertyValue('--ink').trim();
    ctx.lineWidth = 3;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const line of drawing) {
      const first = line[0];
      if (!first) continue;
      ctx.beginPath();
      ctx.moveTo((first[0] * width) / 1000, (first[1] * height) / 1000);
      for (const [x, y] of line) ctx.lineTo((x * width) / 1000, (y * height) / 1000);
      if (line.length === 1) {
        ctx.arc((first[0] * width) / 1000, (first[1] * height) / 1000, 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.stroke();
    }
    if (cursor) {
      ctx.setLineDash([2, 2]);
      ctx.strokeRect((cursor[0] * width) / 1000 - 5, (cursor[1] * height) / 1000 - 5, 10, 10);
      ctx.setLineDash([]);
    }
  }, [drawing, cursor]);

  return (
    <div className="story-drawing">
      <canvas
        ref={canvas}
        width={width}
        height={height}
        aria-label={edit ? c.draw : c.drawing}
        className={edit ? 'story-drawing-input' : undefined}
        tabIndex={edit ? 0 : undefined}
        onPointerDown={
          edit
            ? (event) => {
                if (!event.isPrimary || drawing.length >= 24) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                pointer.current = event.pointerId;
                stroke(point(event));
              }
            : undefined
        }
        onPointerMove={
          edit
            ? (event) => {
                if (pointer.current === event.pointerId) mark(point(event));
              }
            : undefined
        }
        onLostPointerCapture={() => {
          pointer.current = null;
        }}
        onFocus={edit ? () => setCursor([500, 500]) : undefined}
        onBlur={() => {
          setCursor(null);
          setPen(false);
        }}
        onKeyDown={
          edit
            ? (event) => {
                if (!cursor) return;
                if (event.key === ' ' && !event.repeat) {
                  event.preventDefault();
                  if (!pen && drawing.length >= 24) return;
                  if (!pen) stroke(cursor);
                  setPen(!pen);
                  return;
                }
                const directions: Record<string, Point> = {
                  ArrowLeft: [-20, 0],
                  ArrowRight: [20, 0],
                  ArrowUp: [0, -20],
                  ArrowDown: [0, 20],
                };
                const direction = directions[event.key];
                if (!direction) return;
                event.preventDefault();
                const next: Point = [
                  clamp(cursor[0] + direction[0]),
                  clamp(cursor[1] + direction[1]),
                ];
                setCursor(next);
                if (pen) mark(next);
              }
            : undefined
        }
      />
      {edit && (
        <>
          <p>{c.drawInstructions}</p>
          <Button
            type="button"
            disabled={!drawing.length}
            onClick={() => {
              setPen(false);
              edit((lines) => lines.slice(0, -1));
            }}
          >
            {c.undo}
          </Button>
        </>
      )}
    </div>
  );
}
