// Rebuild the transparent lettering after editing localized card copy or bundled fonts.
import { chromium } from '@playwright/test';
import { readFile, mkdir } from 'node:fs/promises';
import { gameCopy } from '../packages/localization/src/games';
const browser = await chromium.launch({
  channel: process.platform === 'win32' ? 'msedge' : undefined,
});
try {
  const dir = 'apps/web/features/games/lettering';
  await mkdir(dir, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1080, height: 360 } });
  for (const locale of ['ar-EG', 'en'] as const) {
    const ar = locale === 'ar-EG',
      font = ar ? 'cairo' : 'inter';
    const file = await readFile(
      'apps/web/node_modules/@fontsource-variable/' +
        font +
        '/files/' +
        font +
        '-' +
        (ar ? 'arabic' : 'latin') +
        '-wght-normal.woff2',
    );
    const c = gameCopy[locale];
    await page.setContent(`<html lang="${locale}" dir="${ar ? 'rtl' : 'ltr'}"><style>
@font-face{font-family:card;src:url(data:font/woff2;base64,${file.toString('base64')});font-weight:100 1000}
body{margin:0;text-align:center;color:white;font-family:card;display:grid;align-content:center;height:100vh}
h1,p{margin:0;line-height:1.55}h1{font-size:112px;font-weight:850}p{font-size:48px;font-weight:600}
</style><body><h1>${c.challenge}</h1><p>${c.play}</p></body></html>`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ omitBackground: true, path: dir + '/' + locale + '.png' });
  }
} finally {
  await browser.close();
}
