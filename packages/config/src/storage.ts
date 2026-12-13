import { AwsClient } from 'aws4fetch';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { mediaLimits } from './media-limits';
const config = z.object({
  STORAGE_ENDPOINT: z.url({ protocol: /^https?$/ }),
  STORAGE_BUCKET: z.string().regex(/^[a-z0-9.-]+$/),
  STORAGE_ACCESS_KEY: z.string().min(1),
  STORAGE_SECRET_KEY: z.string().min(1),
});
export const fingerprint = (b: Buffer) => createHash('sha256').update(b).digest('hex');
export function sniff(b: Buffer) {
  if (b.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpeg';
  if (b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP')
    return 'webp';
  if (/^ftyp(heic|heix|hevc|hevx)$/.test(b.toString('latin1', 4, 12))) return 'heic';
  return null;
}
export function sniffVideo(b: Buffer) {
  if (b.toString('latin1', 4, 8) === 'ftyp' && !sniff(b)) return 'mp4';
  if (b.subarray(0, 4).toString('hex') === '1a45dfa3') return 'webm';
  return null;
}
export function sniffVoice(b: Buffer) {
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WAVE') return 'wav';
  if (b.toString('ascii', 0, 4) === 'OggS') return 'ogg';
  return sniffVideo(b);
}
export function storage() {
  const e = config.parse(process.env);
  const client = new AwsClient({
    service: 's3',
    region: 'us-east-1',
    accessKeyId: e.STORAGE_ACCESS_KEY,
    secretAccessKey: e.STORAGE_SECRET_KEY,
    retries: 0,
  });
  const url = (key: string) => new URL('/' + e.STORAGE_BUCKET + '/' + key, e.STORAGE_ENDPOINT);
  async function send(key: string, method: string, body?: Buffer) {
    const response = await client.fetch(url(key), {
      method,
      body: body ? new Uint8Array(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok && !(method === 'DELETE' && response.status === 404))
      throw Error('UNAVAILABLE');
    return response;
  }
  return {
    async authorize(id: string, bytes: number, reservedAt?: Date) {
      const u = url('quarantine/' + id);
      u.searchParams.set('X-Amz-Expires', String(mediaLimits.uploadGrantSeconds));
      return (
        await client.sign(u, {
          method: 'PUT',
          headers: { 'content-length': String(bytes), 'if-none-match': '*' },
          aws: {
            signQuery: true,
            allHeaders: true,
            datetime: reservedAt?.toISOString().replace(/[:-]|\.\d{3}/g, ''),
          },
        })
      ).url;
    },
    async get(key: string, expected?: number, maxBytes: number = mediaLimits.photo) {
      const r = await send(key, 'GET');
      const n = Number(r.headers.get('content-length'));
      if (!n || n > maxBytes || (expected !== undefined && expected !== n)) {
        await r.body?.cancel();
        throw Error('INVALID_INPUT');
      }
      const b = Buffer.from(await r.arrayBuffer());
      if (n !== b.length) throw Error('INVALID_INPUT');
      return b;
    },
    async list(prefix: string) {
      const target = new URL('/' + e.STORAGE_BUCKET, e.STORAGE_ENDPOINT);
      target.search = new URLSearchParams({
        'list-type': '2',
        'encoding-type': 'url',
        prefix,
      }).toString();
      const response = await client.fetch(target, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw Error('UNAVAILABLE');
      const xml = await response.text();
      if (!xml.includes('<ListBucketResult') || !xml.includes('<IsTruncated>false</IsTruncated>'))
        throw Error('UNAVAILABLE');
      return [...xml.matchAll(/<Key>([^<]*)<\/Key>/g)].map((entry) =>
        decodeURIComponent(entry[1]!),
      );
    },
    put: (key: string, body: Buffer) => send(key, 'PUT', body),
    remove: (key: string) => send(key, 'DELETE'),
  };
}
