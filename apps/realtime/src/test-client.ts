import { io } from 'socket.io-client';
export function connect(
  url: string,
  cookie: string,
  origin = 'http://127.0.0.1:3000',
  headers: Record<string, string> = {},
) {
  return io(url, {
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
    extraHeaders: { ...headers, cookie, origin },
  });
}
