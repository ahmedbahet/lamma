import { readFile } from 'node:fs/promises';
import { joinCode } from '@lamma/validation';
import { gameCopy, load } from '@lamma/localization';
import { cookies } from 'next/headers';
const escape = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const locale = (await cookies()).get('locale')?.value === 'en' ? 'en' : 'ar-EG';
  const { t, dir } = load(locale),
    c = gameCopy[locale];
  if (!joinCode.safeParse((await params).token).success)
    return new Response(t('denied'), { status: 404 });
  const theme = await readFile(process.cwd() + '/../../packages/design-tokens/theme.css', 'utf8');
  const image = new URL(
    '/game-card/' + locale + '.png',
    process.env.WEB_URL ?? 'http://localhost:3000',
  ).href;
  return new Response(
    `<!doctype html><html lang="${locale}" dir="${dir}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<meta property="og:type" content="website"><meta property="og:title" content="${escape(c.challenge)}">
<meta property="og:description" content="${escape(c.play)}"><meta property="og:image" content="${escape(image)}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${escape(c.challenge)}">
<title>${escape(c.challenge)}</title><style>${theme}
*{box-sizing:border-box}body{margin:0;background:var(--background);color:var(--text);font:500 var(--body)/1.7 var(--${dir === 'rtl' ? 'arabic' : 'latin'})}
main{margin:auto;padding:clamp(1rem,5vw,3rem);max-inline-size:32rem}
section{background:var(--surface);border:1px solid var(--edge);border-radius:var(--radius-lg);padding:calc(5*var(--unit))}
h1{font-size:var(--display);margin-block:.4em}h2{font-size:var(--heading)}strong{color:var(--accent)}
input,button,a{display:block;font:inherit;font-weight:700;padding:.75rem;width:100%;min-block-size:var(--touch);border-radius:var(--radius-sm);border:1px solid var(--edge);color:var(--text);background:var(--background);margin-block:.65rem;text-align:center}
button,a{background:var(--action);color:var(--ink);cursor:pointer;text-decoration:none}
button:disabled{opacity:.65}button:focus-visible,input:focus-visible,a:focus-visible{outline:3px solid var(--accent)}
[hidden]{display:none}#options{display:grid;grid-template-columns:1fr 1fr;gap:var(--unit)}
</style><script src="/join.js" defer></script></head><body><main><strong>${t('brand')}</strong><h1>${c.play}</h1>
<section><form id="join"><label for="nickname">${c.guest}</label><input id="nickname" dir="auto" autocomplete="nickname" required maxlength="24" pattern="[\\p{Script=Arabic}a-zA-Z0-9 ]+"><button>${c.enter}</button></form>
<div id="warm" hidden><strong>${c.warm}</strong><h2>${c.puzzle}</h2><div id="options">${['٢', '٤', '٦', '٨'].map((s, i) => `<button data-choice="${'abcd'[i]}">${locale === 'en' ? 2 * (i + 1) : s}</button>`).join('')}</div></div>
<p role="status" id="status" data-error="${escape(t('error'))}" data-offline="${escape(t('offline'))}" data-denied="${escape(t('denied'))}" data-loading="${escape(t('loading'))}" data-done="${c.saved}" data-right="${c.correct}"></p>
<a id="room" hidden>${c.enter}</a></section></main></body></html>`,
    {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy':
          "default-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      },
    },
  );
}
