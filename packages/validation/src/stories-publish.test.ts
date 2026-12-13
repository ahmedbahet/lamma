import { expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { startUpload } from './media';
import { storyPublish } from './stories';

it('bounds story media, trim, and audience inputs', () => {
  const idempotencyKey = randomUUID();
  const video = { idempotencyKey, story: true, video: true, bytes: 30 * 1024 * 1024 };
  expect(startUpload.safeParse(video).success).toBe(true);
  expect(startUpload.safeParse({ ...video, bytes: video.bytes + 1 }).success).toBe(false);
  expect(startUpload.safeParse({ ...video, voice: true }).success).toBe(false);
  expect(
    startUpload.safeParse({ ...video, trim: { startMs: 1000, durationMs: 30001 } }).success,
  ).toBe(false);
  const base = { clientId: idempotencyKey, audience: 'FRIENDS', text: 'Synthetic' };
  expect(storyPublish.safeParse(base).success).toBe(true);
  expect(storyPublish.safeParse({ ...base, text: '' }).success).toBe(false);
  expect(storyPublish.safeParse({ ...base, audience: 'CUSTOM' }).success).toBe(false);
});
