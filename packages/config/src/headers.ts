export function pageHeaders(nonce: string, production: boolean) {
  if(!/^[a-f0-9]{32}$/.test(nonce)) throw Error('Invalid page nonce');
  const connections = production ? "'self' wss:" : "'self' http://localhost:* http://127.0.0.1:* ws: wss:";
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'geolocation=(), camera=(self), microphone=(self), payment=()',
    'Content-Security-Policy': [
      "default-src 'self'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'",
      "object-src 'none'", "img-src 'self' data: blob: https:", "media-src 'self' blob: https:",
      "connect-src " + connections, "worker-src 'self' blob:", "style-src 'self' 'unsafe-inline'",
      "script-src 'self' 'nonce-" + nonce + "' 'strict-dynamic'" + (production ? '' : " 'unsafe-eval'"),
    ].join('; '),
    ...(production ? {'Strict-Transport-Security': 'max-age=31536000'} : {}),
  };
}
