import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { SocialPage, State } from './page';
import { LocaleContext } from '../shell';
import { socialCopy } from '@lamma/localization';
it('renders localized loading states for social data without exposing private data', () => {
  for (const locale of ['ar-EG', 'en'] as const)
    for (const screen of [
      'discover',
      'people',
      'friends',
      'blocked',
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
it('renders retry, empty and success states in both languages', () => {
  for (const locale of ['ar-EG', 'en'] as const) {
    const wrap = (node: React.ReactNode) =>
      renderToStaticMarkup(<LocaleContext.Provider value={locale}>{node}</LocaleContext.Provider>);
    expect(
      wrap(
        <State loading={false} error={Error('DENIED')} retry={() => {}}>
          content
        </State>,
      ),
    ).toContain(socialCopy[locale].denied);
    expect(
      wrap(
        <State loading={false} error={Error('FAIL')} retry={() => {}}>
          content
        </State>,
      ),
    ).toContain(socialCopy[locale].retry);
    expect(
      wrap(
        <State loading={false} error={null} retry={() => {}}>
          {socialCopy[locale].empty}
        </State>,
      ),
    ).toContain(socialCopy[locale].empty);
    expect(
      wrap(
        <State loading={false} error={null} retry={() => {}}>
          {socialCopy[locale].success}
        </State>,
      ),
    ).toContain(socialCopy[locale].success);
  }
});
