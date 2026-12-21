import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { gameCopy } from '@lamma/localization';
import { ReportSubmission } from './report-submission';
import { ImpostorControls } from './impostor';

it('renders localized report categories', () => {
  for (const locale of ['ar-EG', 'en'] as const) {
    const markup = renderToStaticMarkup(<ReportSubmission locale={locale} submission={{ kind: 'bluff', optionId: 'synthetic' }} disabled={false} send={vi.fn()} />);
    expect(markup).toContain(gameCopy[locale].reportSubmission);
    expect(markup).toContain('value="privacy_violation"');
  }
});

it('offers report controls only for other visible players’ entries', () => {
  const markup = renderToStaticMarkup(<ImpostorControls locale="en" active ownSeat={1} reportDisabled={false} send={vi.fn()} report={vi.fn()} view={{
    stage: 'discussion', role: 'crew', category: { ar: 'صنف', en: 'category' },
    clues: [{ seat: 1, text: 'own' }, { seat: 2, text: 'other' }], remarks: [], candidates: [], answered: false,
  }} />);
  expect(markup.split('<summary').length - 1).toBe(1);
  expect(markup).toContain(gameCopy.en.reportSubmission);
});
