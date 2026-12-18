import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { economyCopy, load } from '@lamma/localization';
import { LocaleContext } from '../shell';
import { EconomyFeedback, EconomyRead } from './page';

const read = { isPending: false, error: null, refetch() {} };

it('renders Arabic loading, empty, and permission states', () => {
  const { t } = load('ar-EG');
  expect(renderToStaticMarkup(<EconomyRead query={{ ...read, isPending: true }} />)).toContain(
    t('loading'),
  );
  expect(renderToStaticMarkup(<EconomyRead query={read} empty />)).toContain(
    economyCopy['ar-EG'].empty,
  );
  expect(
    renderToStaticMarkup(<EconomyRead query={{ ...read, error: Error('DENIED') }} />),
  ).toContain(t('denied'));
});

it('renders English retry and success and explains an insufficient balance', () => {
  const view = (error: Error | null, isSuccess: boolean) =>
    renderToStaticMarkup(
      <LocaleContext.Provider value="en">
        <EconomyFeedback mutation={{ isPending: false, isSuccess, error }} retry={() => {}} />
      </LocaleContext.Provider>,
    );
  expect(view(Error('UNAVAILABLE'), false)).toContain('Try again');
  expect(view(Error('INSUFFICIENT_COINS'), false)).toContain(economyCopy.en.funds);
  expect(view(null, true)).toContain(economyCopy.en.success);
});
