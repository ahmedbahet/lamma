import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { load, paymentCopy } from '@lamma/localization';
import { LocaleContext } from '../shell';
import { PaymentRead, PaymentsPage } from './page';

const query = { isPending: false, error: null, refetch() {} };

it('renders localized loading, denial and temporarily unavailable states', () => {
  expect(
    renderToStaticMarkup(<PaymentRead query={{ ...query, isPending: true }}>{null}</PaymentRead>),
  ).toContain(load('ar-EG').t('loading'));
  expect(
    renderToStaticMarkup(
      <PaymentRead query={{ ...query, error: Error('DENIED') }}>{null}</PaymentRead>,
    ),
  ).toContain(load('ar-EG').t('denied'));
  expect(
    renderToStaticMarkup(
      <LocaleContext.Provider value="en">
        <PaymentsPage screen="billing" enabled={false} />
      </LocaleContext.Provider>,
    ),
  ).toContain(paymentCopy.en.unavailable);
});
