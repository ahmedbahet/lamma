import { renderToStaticMarkup } from 'react-dom/server';
import { it, expect } from 'vitest';
import { ProfilePage } from './page';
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
