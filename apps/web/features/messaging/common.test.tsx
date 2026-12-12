import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChatFeedback, ChatState } from './common';
import { LocaleContext } from '../shell';

it('localizes loading, retry, permission denial and confirmation', () => {
  const retry = () => {};
  const ar = renderToStaticMarkup(
    <LocaleContext.Provider value="ar-EG">
      <ChatState waiting failure={null} retry={retry}>
        hidden
      </ChatState>
    </LocaleContext.Provider>,
  );
  expect(ar).toContain('بنحمّل المحادثات');
  expect(ar).not.toContain('hidden');
  const en = renderToStaticMarkup(
    <LocaleContext.Provider value="en">
      <ChatState waiting={false} failure={Error('NOT_FOUND')} retry={retry}>
        private
      </ChatState>
      <ChatFeedback failure={null} success retry={retry} />
    </LocaleContext.Provider>,
  );
  expect(en).toContain('This conversation is unavailable.');
  expect(en).toContain('Retry');
  expect(en).toContain('Saved.');
  expect(en).not.toContain('private');
});
