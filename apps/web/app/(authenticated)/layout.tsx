import { Shell } from '../../features/shell';
import { IncomingCall } from '../../features/live/calls';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
export default async function Layout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  return (
    <Shell
      locale={jar.get('locale')?.value === 'en' ? 'en' : 'ar-EG'}
      theme={jar.get('theme')?.value ?? 'dark'}
    >
      <IncomingCall />
      {children}
    </Shell>
  );
}
