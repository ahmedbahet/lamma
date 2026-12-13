import { CallScreen } from '../../../../features/live/calls';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <CallScreen id={(await params).id} />;
}
