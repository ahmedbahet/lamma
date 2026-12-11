import { cookies } from 'next/headers';
import { AccountPage, type Screen } from './account';
import './account.css';
export async function AccountRoute({ screen }: { screen: Screen }) {
  const locale = (await cookies()).get('locale')?.value === 'en' ? 'en' : 'ar-EG';
  return <AccountPage locale={locale} screen={screen} />;
}
