import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { supportCopy } from '@lamma/localization';
import { LocaleContext } from '../shell';
import { SupportPage } from './page';

it.each(['ar-EG', 'en'] as const)('renders localized help articles and support entry points in %s', (locale) => {
  const markup = renderToStaticMarkup(<LocaleContext.Provider value={locale}>
    <SupportPage />
  </LocaleContext.Provider>);
  const copy = supportCopy[locale];
  for (const title of [copy.newTicket, copy.appeals, copy.search, ...copy.articles.map(([title]) => title)])
    expect(markup).toContain(title);
});
