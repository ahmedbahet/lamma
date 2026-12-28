export function socketOrigin(location: Pick<Location, 'hostname' | 'origin' | 'protocol'>) {
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (process.env.NODE_ENV === 'production' || location.protocol === 'https:' || !local)
    return location.origin;
  return process.env.NEXT_PUBLIC_REALTIME_URL ?? 'http://' + location.hostname + ':4001';
}
