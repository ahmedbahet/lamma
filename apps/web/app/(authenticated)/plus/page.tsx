import { featureEnabled } from '@lamma/config';
import { PaymentsPage } from '../../../features/payments/page';

export default function Page() {
  return <PaymentsPage screen="plus" enabled={featureEnabled('payments')} />;
}
