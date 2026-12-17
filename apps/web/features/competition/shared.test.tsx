import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { LocaleContext } from '../shell';
import { MutationState, ReadState } from './shared';

const base = { isPending: false, error: null, refetch() {} };

it('renders Arabic loading, empty, denied, and saved states', () => {
  expect(renderToStaticMarkup(<ReadState query={{ ...base, isPending: true }} />)).toContain('جاري التحميل');
  expect(renderToStaticMarkup(<ReadState query={base} empty />)).toContain('لسه مفيش حاجة هنا');
  expect(renderToStaticMarkup(<ReadState query={{ ...base, error: Error('DENIED') }} />)).toContain('معندكش صلاحية');
  expect(renderToStaticMarkup(<MutationState mutation={{ ...base, isSuccess: true }} />)).toContain('اتحفظ');
});

it('shows a retry button for a failed English query', () => {
  const markup = renderToStaticMarkup(<LocaleContext.Provider value="en">
    <ReadState query={{ ...base, error: Error('UNAVAILABLE') }} />
  </LocaleContext.Provider>);
  expect(markup).toContain('Try again');
  expect(markup).toContain('<button');
});
