import { SocialPage } from '../../../../features/social/page';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SocialPage screen="community" id={id} />;
}
