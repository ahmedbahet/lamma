import { useEffect, useRef, type PointerEvent } from 'react';
import type { DrawingView } from '@lamma/validation';

type Batch = DrawingView['drawing']['batches'][number];
type Point = [number, number];
const size = 1000;

export default function Canvas({
  batches,
  editable,
  label,
  send,
}: {
  batches: Batch[];
  editable: boolean;
  label: string;
  send: (action: { kind: 'stroke'; batch: number; segments: Batch }) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pointer = useRef<Point | null>(null);
  const inFlight = useRef<{ index: number; segments: Batch } | null>(null);
  const queued = useRef<Batch>([]);
  const latest = useRef({ batches, editable, send });
  useEffect(() => {
    latest.current = { batches, editable, send };
  }, [batches, editable, send]);
  useEffect(() => {
    if (inFlight.current && batches.length > inFlight.current.index) inFlight.current = null;
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, size, size);
    for (const batch of batches) paint(context, batch);
    if (inFlight.current) paint(context, inFlight.current.segments);
    paint(context, queued.current);
  }, [batches]);
  useEffect(() => {
    const interval = setInterval(() => {
      const next = latest.current;
      if (!next.editable || next.batches.length >= 60) return;
      if (!inFlight.current && queued.current.length)
        inFlight.current = { index: next.batches.length, segments: queued.current.splice(0, 24) };
      const batch = inFlight.current;
      if (batch) next.send({ kind: 'stroke', batch: batch.index, segments: batch.segments });
    }, 250);
    return () => clearInterval(interval);
  }, []);

  const point = (event: PointerEvent<HTMLCanvasElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    const bounded = (value: number) => Math.max(0, Math.min(size, Math.round(size * value)));
    return [
      bounded((event.clientX - rect.left) / rect.width),
      bounded((event.clientY - rect.top) / rect.height),
    ];
  };
  return (
    <canvas
      ref={canvas}
      aria-label={label}
      role="img"
      width={size}
      height={size}
      className="drawing-canvas"
      onPointerDown={(event) => {
        if (!event.isPrimary || !latest.current.editable) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pointer.current = point(event);
      }}
      onPointerMove={(event) => {
        if (
          !pointer.current ||
          !event.isPrimary ||
          queued.current.length >= 1440 ||
          latest.current.batches.length >= 60
        )
          return;
        const next = point(event);
        const line: Batch[number] = [...pointer.current, ...next];
        queued.current.push(line);
        pointer.current = next;
        const context = canvas.current?.getContext('2d');
        if (context) paint(context, [line]);
      }}
      onLostPointerCapture={() => {
        pointer.current = null;
      }}
    />
  );
}

function paint(context: CanvasRenderingContext2D, segments: Batch) {
  context.lineWidth = 6;
  context.lineCap = 'round';
  context.beginPath();
  for (const [x, y, endX, endY] of segments) {
    context.moveTo(x, y);
    context.lineTo(endX, endY);
  }
  context.stroke();
}
