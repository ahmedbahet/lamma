import { it, expect } from 'vitest';
import { sniff, sniffVideo } from '@lamma/config/storage';
import { startUpload } from '@lamma/validation';
import { randomUUID, randomUUIDv7 } from 'node:crypto';
it('sniffs signatures and bounds upload size', () => {
  expect(sniff(Buffer.from('photo.jpeg'))).toBeNull();
  expect(sniff(Buffer.from('ffd8ff', 'hex'))).toBe('jpeg');
  expect(sniff(Buffer.from('RIFF1234WEBP'))).toBe('webp');
  expect(sniff(Buffer.from('1234ftypheic'))).toBe('heic');
  for (const bytes of [0, 15728641, 1.5])
    expect(startUpload.safeParse({ bytes, idempotencyKey: randomUUID() }).success).toBe(false);
});

it('only authorizes larger video uploads when scoped to a chat', () => {
  const video = { bytes: 50 * 1024 * 1024, idempotencyKey: randomUUID(), video: true };
  expect(startUpload.safeParse(video).success).toBe(false);
  expect(startUpload.safeParse({ ...video, chatId: randomUUIDv7() }).success).toBe(true);
  expect(
    startUpload.safeParse({ ...video, chatId: randomUUIDv7(), bytes: video.bytes + 1 }).success,
  ).toBe(false);
  expect(sniffVideo(Buffer.from('1234ftypmp42'))).toBe('mp4');
  expect(sniffVideo(Buffer.from('1234ftypheic'))).toBeNull();
});
