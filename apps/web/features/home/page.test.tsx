import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { load, storyCopy } from '@lamma/localization';
import { HomePage } from './page';
import { LocaleContext } from '../shell';

it('renders the Home heading and loading state in both locales', () => {
  for (const locale of ['ar-EG', 'en'] as const) {
    const markup = renderToStaticMarkup(
      <LocaleContext.Provider value={locale}>
        <HomePage />
      </LocaleContext.Provider>,
    );
    expect(markup).toContain(load(locale).t('home'));
    expect(markup).toContain(storyCopy[locale].loading);
  }
});
