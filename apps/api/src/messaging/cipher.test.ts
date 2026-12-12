import { expect, it } from 'vitest';
import { decryptText, encryptText, messageKey } from './cipher';

const identity = { conversationId: 'conversation', senderId: 'sender', clientId: 'client' };
const key = Buffer.alloc(32, 1);

it('encrypts mixed-direction text with authenticated row identity and new nonces', () => {
  const message = 'رسالة خاصة 😀 Synthetic';
  const first = encryptText(key, identity, message);
  expect(first.includes(Buffer.from(message))).toBe(false);
  expect(first.equals(encryptText(key, identity, message))).toBe(false);
  expect(decryptText(key, identity, first)).toBe(message);
  expect(() => decryptText(key, { ...identity, senderId: 'other' }, first)).toThrow();
  first[first.length - 1] = first[first.length - 1]! ^ 1;
  expect(() => decryptText(key, identity, first)).toThrow();
});

it('requires a dedicated valid key in production', () => {
  expect(() => messageKey({ NODE_ENV: 'production', SESSION_SECRET: 'synthetic' })).toThrow();
  expect(() => messageKey({ NODE_ENV: 'test', MESSAGING_ENCRYPTION_KEY: 'invalid' })).toThrow();
  expect(
    messageKey({ NODE_ENV: 'production', MESSAGING_ENCRYPTION_KEY: key.toString('base64url') }),
  ).toEqual(key);
  expect(messageKey({ NODE_ENV: 'test', SESSION_SECRET: 'synthetic' })).toHaveLength(32);
});
