import {load} from '@lamma/localization';
export const dynamic='force-static';
export function GET(){
  const ar=load('ar-EG').t, en=load('en').t;
  const html=`<!doctype html><html dir="rtl" lang="ar-EG"><head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${ar('brand')} · ${ar('offline')}</title>
  <style>body{color-scheme:light dark;font:1.2rem/1.6 system-ui;margin:12vh auto;padding-inline:1rem;text-align:center}a{display:inline-block;padding:1rem;min-block-size:44px}</style>
  </head><body><main><h1>${ar('brand')}</h1>
  <p>${ar('offline')}</p><p lang="en" dir="ltr">${en('offline')}</p>
  <a href="/home">${ar('retry')} · <bdi lang="en">${en('retry')}</bdi></a>
  </main></body></html>`;
  return new Response(html,{headers:{
    'Content-Type':'text/html; charset=utf-8','X-Lamma-Offline':'1',
    'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    'Referrer-Policy':'no-referrer',
  }});
}
