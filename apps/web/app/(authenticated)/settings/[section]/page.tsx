import { notFound } from 'next/navigation';
import { featureEnabled } from '@lamma/config';
import { SettingsPage } from '../../../../features/settings/page';
import { isSettingsSection } from '../../../../features/settings/sections';

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!isSettingsSection(section)) notFound();
  return <SettingsPage section={section} dating={featureEnabled('dating')}
    calls={featureEnabled('calls')} rooms={featureEnabled('voice_rooms')} />;
}
