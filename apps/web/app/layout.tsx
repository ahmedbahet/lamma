import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { load } from '@lamma/localization';
import '@fontsource-variable/cairo/index.css';
import '@fontsource-variable/inter/index.css';
import '@lamma/ui/styles.css';
import './shell.css';
export default async function RootLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  const locale = jar.get('locale')?.value === 'en' ? 'en' : 'ar-EG';
  const preference = jar.get('theme')?.value;
  const theme = preference === 'system' || preference === 'light' ? preference : 'dark';
  return (
    <html lang={locale} dir={load(locale).dir} data-theme={theme}
      data-reduce-motion={jar.get('reduceMotion')?.value === 'true'}
      data-large-text={jar.get('largeText')?.value === 'true'}>
      <body>{children}</body>
    </html>
  );
}
