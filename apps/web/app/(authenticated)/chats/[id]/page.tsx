import { ChatThread } from '../../../../features/messaging/thread';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ requested?: string }>;
}) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  return <ChatThread id={id} requested={search.requested === '1'} />;
}
