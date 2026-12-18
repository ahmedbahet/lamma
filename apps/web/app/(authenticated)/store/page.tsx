import { EconomyPage } from '../../../features/economy/page';
import { featureEnabled } from '@lamma/config';
export default function Page() {
  return <EconomyPage screen="store" paymentsEnabled={featureEnabled('payments')} />;
}
