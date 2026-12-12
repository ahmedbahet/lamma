import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

type Identity = { conversationId: string; senderId: string; clientId: string };
const algorithm = 'aes-256-gcm';
const version = 1;
const nonceLength = 12;
const tagLength = 16;
const associatedData = ({ conversationId, senderId, clientId }: Identity) =>
  Buffer.from(`lamma:message:v1:${conversationId}:${senderId}:${clientId}`);

export function messageKey(env = process.env) {
  const configured = env.MESSAGING_ENCRYPTION_KEY;
  if (configured && /^[\w-]{43}$/.test(configured)) {
    const key = Buffer.from(configured, 'base64url');
    if (key.length === 32 && key.toString('base64url') === configured) return key;
  }
  if (configured || env.NODE_ENV === 'production' || !env.SESSION_SECRET)
    throw Error('MESSAGING_KEY_UNAVAILABLE');
  return Buffer.from(
    hkdfSync('sha256', env.SESSION_SECRET, 'lamma', 'development-message-key-v1', 32),
  );
}

export function encryptText(key: Buffer, identity: Identity, text: string) {
  const nonce = randomBytes(nonceLength);
  const cipher = createCipheriv(algorithm, key, nonce);
  cipher.setAAD(associatedData(identity));
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([Buffer.from([version]), nonce, cipher.getAuthTag(), body]);
}

export function decryptText(key: Buffer, identity: Identity, value: Uint8Array) {
  const offset = 1 + nonceLength + tagLength;
  if (value[0] !== version || value.length <= offset) throw Error('INVALID_MESSAGE_CIPHERTEXT');
  const nonce = value.subarray(1, 1 + nonceLength);
  const decipher = createDecipheriv(algorithm, key, nonce);
  decipher.setAAD(associatedData(identity));
  decipher.setAuthTag(value.subarray(1 + nonceLength, offset));
  return Buffer.concat([decipher.update(value.subarray(offset)), decipher.final()]).toString(
    'utf8',
  );
}
