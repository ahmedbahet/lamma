import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { LocaleContext } from '../shell';
import { LiveFeedback, LiveState } from './common';

it('provides localized loading, permission, retry, and success feedback', () => {
  expect(renderToStaticMarkup(<LiveState loading />)).toContain('جاري التحميل');
  expect(renderToStaticMarkup(<LiveState error={Error('NOT_FOUND')} retry={() => {}} />)).toContain(
    'مش مسموح',
  );
  const error = renderToStaticMarkup(
    <LocaleContext.Provider value="en">
      <LiveState error={Error('UNAVAILABLE')} retry={() => {}} />
    </LocaleContext.Provider>,
  );
  expect(error).toContain('Try again');
  expect(error).toContain('<button');
  expect(renderToStaticMarkup(<LiveFeedback saved />)).toContain('تم');
});
