// Compare canonical origins, never a client-supplied Host or forwarding header.
export function validWebOrigin(value: string) {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  if (value !== url.origin) return false;
  if (url.protocol === 'http:')
    return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  return (
    url.protocol === 'https:' &&
    url.hostname.length <= 253 &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(url.hostname)
  );
}

export function acceptsWebOrigin(
  config: { WEB_URL: string; NODE_ENV: string },
  origin: string | undefined,
) {
  return (
    origin === config.WEB_URL ||
    (config.NODE_ENV !== 'production' &&
      config.WEB_URL === 'http://localhost:3000' &&
      origin === 'http://127.0.0.1:3000')
  );
}
