import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';

export function phoneKeys() {
  const { PHONE_ENCRYPTION_KEY: enc, PHONE_INDEX_KEY: idx } = process.env;
  if (!enc || !idx || !/^[a-f0-9]{64}$/.test(enc) || !/^[a-f0-9]{64}$/.test(idx) ||
    enc === idx || [process.env.FIELD_ENCRYPTION_KEY, process.env.SESSION_SECRET].some(k => k === enc || k === idx))
    throw Error('Independent phone keys required');
  return { enc: Buffer.from(enc,'hex'), idx: Buffer.from(idx,'hex') };
}
export function phoneIndex(phone: string) {
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) throw Error('INVALID_INPUT');
  return 'p1:' + createHmac('sha256',phoneKeys().idx).update(phone).digest('base64url');
}
export function protectPhone(phone: string, context = 'identity') {
  const value = phoneIndex(phone);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm',phoneKeys().enc,iv);
  cipher.setAAD(Buffer.from(context + ':' + value));
  const encrypted = Buffer.concat([iv,cipher.update(phone),cipher.final(),cipher.getAuthTag()]);
  return { value, phoneCipher: encrypted.toString('base64url') };
}
export function openPhone(index: string, encoded: string | null, context = 'identity') {
  if (!encoded) throw Error('VERIFICATION_FAILED');
  const raw = Buffer.from(encoded,'base64url');
  const cipher = createDecipheriv('aes-256-gcm',phoneKeys().enc,raw.subarray(0,12));
  cipher.setAAD(Buffer.from(context + ':' + index));
  cipher.setAuthTag(raw.subarray(-16));
  return Buffer.concat([cipher.update(raw.subarray(12,-16)),cipher.final()]).toString();
}
