import { renderToStaticMarkup as render } from 'react-dom/server';
import { expect, it } from 'vitest';
import { ErrorState, EmptyState, OfflineBanner, Skeleton, Toast } from './index';
it('exposes named loading, empty, retry, offline and success states', () => {
  expect(render(<Skeleton label="load" />)).toContain('aria-label="load"');
  expect(render(<EmptyState>empty</EmptyState>)).toContain('empty');
  expect(
    render(
      <ErrorState label="retry" retry={() => {}}>
        error
      </ErrorState>,
    ),
  ).toContain('retry');
  expect(render(<OfflineBanner>offline</OfflineBanner>)).toContain('role="status"');
  expect(render(<Toast>success</Toast>)).toContain('role="status"');
});
