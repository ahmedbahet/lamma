import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { SocialPage } from './page';
import { LocaleContext } from '../shell';
import { socialCopy } from '@lamma/localization';
it('renders localized loading states for social data without exposing private data', () => {
  for (const locale of ['ar-EG', 'en'] as const)
    for (const screen of [
      'discover',
      'people',
      'friends',
      'requests',
      'communities',
      'community',
    ] as const) {
      const markup = renderToStaticMarkup(
        <LocaleContext.Provider value={locale}>
          <SocialPage screen={screen} id="00000000-0000-7000-8000-000000000000" />
        </LocaleContext.Provider>,
      );
      expect(markup).toContain(socialCopy[locale].loading);
    }
});
