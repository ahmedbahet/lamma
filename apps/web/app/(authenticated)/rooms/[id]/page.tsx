import { RoomScreen } from '../../../../features/live/room-detail';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <RoomScreen id={(await params).id} />;
}
