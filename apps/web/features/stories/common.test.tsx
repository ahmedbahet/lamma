import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { storyCopy } from '@lamma/localization';
import { LocaleContext } from '../shell';
import { StoryState } from './common';

it('renders localized loading, permission, retry and content states', () => {
  for (const locale of ['ar-EG', 'en'] as const) {
    const render = (loading: boolean, error: Error | null) =>
      renderToStaticMarkup(
        <LocaleContext.Provider value={locale}>
          <StoryState loading={loading} error={error} retry={() => {}}>
            {storyCopy[locale].published}
          </StoryState>
        </LocaleContext.Provider>,
      );
    expect(render(true, null)).toContain(storyCopy[locale].loading);
    expect(render(false, new Error('NOT_FOUND'))).toContain(storyCopy[locale].denied);
    expect(render(false, new Error('UNAVAILABLE'))).toContain(storyCopy[locale].retry);
    expect(render(false, null)).toContain(storyCopy[locale].published);
  }
});
