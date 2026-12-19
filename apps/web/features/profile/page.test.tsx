import { renderToStaticMarkup } from 'react-dom/server';
import { it, expect } from 'vitest';
import { ProfilePage, Report } from './page';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LocaleContext } from '../shell';
import { load } from '@lamma/localization';
it('renders all localized loading states before private data', () => {
  for (const locale of ['ar-EG', 'en'] as const)
    for (const screen of ['view', 'me', 'edit', 'gallery'] as const) {
      const markup = renderToStaticMarkup(
        <LocaleContext.Provider value={locale}>
          <ProfilePage screen={screen} />
        </LocaleContext.Provider>,
      );
      expect(markup).toContain(load(locale).t('loading'));
      expect(markup).not.toContain('<input');
    }
});

it('renders localized report categories for each profile surface', () => {
  for (const locale of ['ar-EG', 'en'] as const) {
    for (const source of ['profile', 'account', 'photo'] as const) {
      const markup = renderToStaticMarkup(
        <LocaleContext.Provider value={locale}>
          <QueryClientProvider client={new QueryClient()}>
            <Report username="example" source={source} photoId={source === 'photo' ? 'example' : undefined} />
          </QueryClientProvider>
        </LocaleContext.Provider>,
      );
      expect(markup).toContain('value="privacy_violation"');
      expect(markup).toContain(load(locale).t(source === 'photo' ? 'p.reportPhoto' : source === 'account' ? 'p.reportAccount' : 'p.reportProfile'));
    }
  }
});
