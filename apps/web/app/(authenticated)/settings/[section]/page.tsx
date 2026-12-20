import { notFound } from 'next/navigation';
import { featureEnabled } from '@lamma/config';
import { SettingsPage } from '../../../../features/settings/page';
import { isSettingsSection } from '../../../../features/settings/sections';

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!isSettingsSection(section)) notFound();
  const development = process.env.NODE_ENV !== 'production';
  return <SettingsPage section={section} dating={featureEnabled('dating')}
    calls={featureEnabled('calls')} rooms={featureEnabled('voice_rooms')}
    mockPhone={development && (process.env.VERIFICATION_PROVIDER ?? 'mock') === 'mock'}
    canRequestDeletion={development}
    mockEmail={development && process.env.EMAIL_PROVIDER !== 'disabled'} />;
}
