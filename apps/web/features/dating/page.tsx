'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { dating } from '@lamma/api-client';
import { Card } from '@lamma/ui';
import { useLiveFeatures } from '../live/common';
import { BlindDate, DatingChat } from './communication';
import { DatingRead, datingRoute, useDatingCopy } from './common';
import { Crushes, Discovery, Matches } from './people';
import { DatingRooms } from './rooms';
import { Compatibility, Onboarding, PreferencesEditor, ProfileEditor } from './settings';
import { datingTabs, type DatingRoute } from './routes';

function RouteContent({ route, id }: { route: DatingRoute; id?: string }) {
  switch (route) {
    case 'discover':
      return <Discovery />;
    case 'likes':
      return <Matches kind="likes" />;
    case 'matches':
      return id ? <DatingChat id={id} /> : <Matches kind="matches" />;
    case 'crushes':
      return <Crushes />;
    case 'blind-date':
      return <BlindDate />;
    case 'compatibility':
      return <Compatibility />;
    case 'profile':
      return <ProfileEditor />;
    case 'preferences':
      return <PreferencesEditor />;
    case 'rooms':
      return <DatingRooms id={id} />;
    default:
      return null;
  }
}

export function DatingPage({ route, id }: { route: DatingRoute; id?: string }) {
  const { c, t } = useDatingCopy();
  const { voice_rooms } = useLiveFeatures();
  const enrollment = useQuery({
    queryKey: ['dating', 'enrollment'],
    queryFn: dating.enrollment,
    retry: false,
  });
  const status = enrollment.data;
  const title = route === 'matches' && id ? c.chat : c[route];
  return (
    <section className="dating-page" aria-labelledby="dating-title">
      <h1 id="dating-title">{title}</h1>
      <DatingRead query={enrollment}>
        {status && (
          <>
            {status.eligible && (
              <div className="dating-nav" role="navigation" aria-label={c.dating}>
                {datingTabs
                  .filter((tab) => tab !== 'rooms' || voice_rooms)
                  .map((tab) => (
                    <Link
                      key={tab}
                      href={datingRoute(tab)}
                      aria-current={route === tab ? 'page' : undefined}
                    >
                      {c[tab]}
                    </Link>
                  ))}
                <Link
                  href={datingRoute('onboarding')}
                  aria-current={route === 'onboarding' ? 'page' : undefined}
                >
                  {c.rules}
                </Link>
              </div>
            )}
            {route === 'dating' ? (
              <Card>
                <div className="dating-stack">
                  <p>{c.preview}</p>
                  <Link
                    className="dating-link"
                    href={datingRoute(status.eligible ? 'discover' : 'onboarding')}
                  >
                    {status.eligible ? c.discover : c.start}
                  </Link>
                </div>
              </Card>
            ) : route === 'onboarding' ? (
              <Onboarding status={status} />
            ) : status.eligible ? (
              <RouteContent route={route} id={id} />
            ) : (
              <Card>
                <div className="dating-stack">
                  <p role="alert">{t('denied')}</p>
                  <Link className="dating-link" href={datingRoute('onboarding')}>
                    {c.onboarding}
                  </Link>
                </div>
              </Card>
            )}
          </>
        )}
      </DatingRead>
    </section>
  );
}
