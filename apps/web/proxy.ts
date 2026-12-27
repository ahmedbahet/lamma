import { NextResponse, type NextRequest } from 'next/server';
import { pageHeaders } from '@lamma/config';
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  const security = pageHeaders(crypto.randomUUID().replaceAll('-', ''), process.env.NODE_ENV === 'production');
  headers.set('Content-Security-Policy', security['Content-Security-Policy']);
  const response = NextResponse.next({request: {headers}});
  for(const [name,value] of Object.entries(security)) response.headers.set(name,value);
  return response;
}
export const config = {matcher: ['/((?!api/|offline$|join/|_next/|sw.js|favicon.ico).*)']};
