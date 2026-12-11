import { it, expect } from 'vitest';
import { sniff } from '@lamma/config/storage';
import { startUpload } from '@lamma/validation';
import { randomUUID } from 'node:crypto';
it('sniffs signatures and bounds upload size', () => {
  expect(sniff(Buffer.from('photo.jpeg'))).toBeNull();
  expect(sniff(Buffer.from('ffd8ff', 'hex'))).toBe('jpeg');
  expect(sniff(Buffer.from('RIFF1234WEBP'))).toBe('webp');
  expect(sniff(Buffer.from('1234ftypheic'))).toBe('heic');
  for (const bytes of [0, 15728641, 1.5])
    expect(startUpload.safeParse({ bytes, idempotencyKey: randomUUID() }).success).toBe(false);
});
