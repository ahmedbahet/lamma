import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import type { Locale } from '@lamma/localization';
export async function renderCard(locale: Locale, root = process.cwd()) {
  const theme = await readFile(root + '/../../packages/design-tokens/theme.css', 'utf8');
  const color = (token: string) => theme.match(new RegExp('--' + token + ': (#[a-f0-9]{6});'))![1]!;
  const ink = color('background'),
    purple = color('hero'),
    cyan = color('rooms'),
    gold = color('rewards'),
    accent = color('accent');
  const svg = `<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="sky" x2="1" y2="1"><stop stop-color="${purple}"/><stop offset="1" stop-color="${ink}"/></linearGradient>
<path id="star" d="M0 -38Q3 -4 34 0Q3 4 0 38Q-3 4 -34 0Q-3 -4 0 -38Z"/></defs>
<rect width="1200" height="630" fill="url(#sky)"/>
<g fill="none" stroke="${accent}" stroke-width="3" opacity=".38">
${Array.from({ length: 7 }, (_, i) => `<circle cx="1195" cy="8" r="${136 + 22 * i}"/><circle cx="0" cy="630" r="${136 + 22 * i}"/>`).join('')}</g>
<g fill="${gold}"><use href="#star" x="183" y="121"/><use href="#star" x="1010" y="510"/></g>
<g fill="${cyan}"><circle cx="973" cy="134" r="11"/><circle cx="227" cy="504" r="11"/></g>
<path fill="${gold}" d="M541 75L576 99L600 61L624 99L659 75L644 130H556Z"/><rect x="556" y="138" width="88" height="8" rx="4" fill="${gold}"/>
<rect x="535" y="515" width="130" height="9" rx="5" fill="${cyan}"/></svg>`;
  const lettering = await readFile(root + '/features/games/lettering/' + locale + '.png');
  return sharp(Buffer.from(svg))
    .composite([{ input: lettering, left: 60, top: 150 }])
    .png()
    .toBuffer();
}
