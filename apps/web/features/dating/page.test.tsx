import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { datingCopy, load } from '@lamma/localization';
import { LocaleContext } from '../shell';
import { DatingFeedback, DatingRead } from './common';

const query = { isPending: false, error: null, refetch() {} };

it('renders Arabic loading, empty and access-denied states', () => {
  const { t } = load('ar-EG');
  expect(renderToStaticMarkup(<DatingRead query={{ ...query, isPending: true }} />)).toContain(
    t('loading'),
  );
  expect(
    renderToStaticMarkup(<DatingRead query={query} empty={datingCopy['ar-EG'].empty} />),
  ).toContain(datingCopy['ar-EG'].empty);
  expect(
    renderToStaticMarkup(<DatingRead query={{ ...query, error: Error('DENIED') }} />),
  ).toContain(t('denied'));
});

it('renders English retry and success feedback', () => {
  const view = renderToStaticMarkup(
    <LocaleContext.Provider value="en">
      <DatingRead query={{ ...query, error: Error('UNAVAILABLE') }} />
      <DatingFeedback saved />
    </LocaleContext.Provider>,
  );
  expect(view).toContain(datingCopy.en.retry);
  expect(view).toContain(datingCopy.en.saved);
});
