import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { featureEnabled } from '@lamma/config';

export default function DatingLayout({ children }: { children: ReactNode }) {
  if (!featureEnabled('dating')) notFound();
  return children;
}
