import { SocialPage } from '../../../features/social/page';
import { featureEnabled } from '@lamma/config';
export default function Page() {
  return <SocialPage screen="people" paymentsEnabled={featureEnabled('payments')} />;
}
