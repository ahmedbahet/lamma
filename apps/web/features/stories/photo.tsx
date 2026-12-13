'use client';

import { useEffect, useRef } from 'react';
import { useStoryCopy } from './common';

export function StoryPhoto({
  file,
  zoom,
  onError,
  canvas,
}: {
  file: File;
  zoom: number;
  onError: () => void;
  canvas: React.RefObject<HTMLCanvasElement | null>;
}) {
  const copy = useStoryCopy();
  const bitmap = useRef<ImageBitmap | null>(null);
  const onFailure = useRef(onError);
  useEffect(() => {
    onFailure.current = onError;
  }, [onError]);
  useEffect(() => {
    let cancelled = false;
    void createImageBitmap(file)
      .then((image) => {
        if (cancelled) {
          image.close();
          return;
        }
        if (image.width * image.height > 32000000) {
          image.close();
          onFailure.current();
          return;
        }
        bitmap.current = image;
        draw(image, canvas.current, zoom);
      })
      .catch(() => {
        if (!cancelled) onFailure.current();
      });
    return () => {
      cancelled = true;
      bitmap.current?.close();
      bitmap.current = null;
    };
  }, [file, canvas, zoom]);
  return <canvas ref={canvas} aria-label={copy.crop} />;
}

function draw(image: ImageBitmap, canvas: HTMLCanvasElement | null, zoom: number) {
  if (!canvas) return;
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const width = image.width * scale;
  const height = image.height * scale;
  canvas.width = Math.max(1, Math.round((width * 100) / zoom));
  canvas.height = Math.max(1, Math.round((height * 100) / zoom));
  canvas.dataset.ready = 'true';
  canvas
    .getContext('2d')
    ?.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
}
