import { ProfilePage } from '../../../../features/profile/page';
export default async function Page({ params }: { params: Promise<{ username: string }> }) {
  return <ProfilePage screen="view" username={(await params).username} />;
}
