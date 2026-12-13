import { createHmac, timingSafeEqual } from 'node:crypto';
export function sign(secret: string, viewer: string, id: string, variant: string, expires: number) {
  return createHmac('sha256', secret)
    .update(JSON.stringify(['media-v1', viewer, id, variant, expires]))
    .digest('base64url');
}
export function issue(
  secret: string,
  viewer: string,
  id: string,
  variant: string,
  now = Date.now(),
  deadline = Infinity,
) {
  const expires = Math.min(now + 120000, deadline);
  if (expires <= now) throw Error('NOT_FOUND');
  const query = new URLSearchParams({
    variant,
    expires: String(expires),
    signature: sign(secret, viewer, id, variant, expires),
  });
  return { url: '/api/v1/media/content/' + id + '?' + query, expires };
}
export function verify(
  secret: string,
  viewer: string,
  id: string,
  query: { variant: string; expires: string; signature: string },
  now = Date.now(),
) {
  const expiry = Number(query.expires);
  const expected = sign(secret, viewer, id, query.variant, expiry);
  if (
    expiry <= now ||
    expiry > now + 120000 ||
    query.signature.length !== expected.length ||
    !timingSafeEqual(Buffer.from(expected), Buffer.from(query.signature))
  )
    throw Error('NOT_FOUND');
}
