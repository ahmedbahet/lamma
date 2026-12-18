import { SocialPage } from '../../../features/social/page';
import { featureEnabled } from '@lamma/config';
export default function Page() {
  return <SocialPage screen="discover" paymentsEnabled={featureEnabled('payments')} />;
}
