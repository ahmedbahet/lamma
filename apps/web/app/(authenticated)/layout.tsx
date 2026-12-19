import { Shell } from '../../features/shell';
import { IncomingCall } from '../../features/live/calls';
import { LiveFeaturesProvider } from '../../features/live/common';
import { featureEnabled } from '@lamma/config';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
export default async function Layout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  return (
    <Shell
      locale={jar.get('locale')?.value === 'en' ? 'en' : 'ar-EG'}
      theme={jar.get('theme')?.value ?? 'dark'}
      dating={featureEnabled('dating')}
      devicePreferences={{
        reduceMotion: jar.get('reduceMotion')?.value === 'true',
        largeText: jar.get('largeText')?.value === 'true',
        dataSaver: jar.get('dataSaver')?.value === 'true',
      }}
    >
      <LiveFeaturesProvider
        flags={{ calls: featureEnabled('calls'), voice_rooms: featureEnabled('voice_rooms') }}
      >
        <IncomingCall />
        {children}
      </LiveFeaturesProvider>
    </Shell>
  );
}
