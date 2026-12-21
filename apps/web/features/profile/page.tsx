'use client';
import { useContext, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  QueryClientProvider,
  QueryClient,
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { profiles } from '@lamma/api-client';
import {
  profilePatch,
  reportReason,
  type ProfilePatch,
  type ProfileView,
  type GalleryView,
} from '@lamma/validation';
import { chatCopy, economyCopy, load, paymentCopy } from '@lamma/localization';
import { Button, Input, Card, Toast, EmptyState, ErrorState, Skeleton } from '@lamma/ui';
import { LocaleContext, ShellPreferences } from '../shell';
import { ChatFeedback, clientId, useOnline } from '../messaging/common';
import dynamic from 'next/dynamic';
import './profile.css';
const Editor = dynamic(() => import('./editor'));
type Props = { screen: 'view' | 'me' | 'edit' | 'gallery'; username?: string };
export function useText() {
  return load(useContext(LocaleContext)).t;
}
export function ProfilePage(props: Props) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <Content {...props} />
    </QueryClientProvider>
  );
}
function Content({ screen, username }: Props) {
  const t = useText();
  const locale = useContext(LocaleContext);
  const profile = useQuery({
    queryKey: ['profile', 'user', username],
    queryFn: () => profiles.get(username),
  });
  const p = profile.data;
  const photos = useQuery({
    queryKey: ['profile', 'gallery', p?.username],
    enabled: !!p && screen !== 'edit',
    queryFn: () => profiles.photos(p!.username),
    refetchInterval: 60000,
  });
  const error = profile.error ?? photos.error;
  if (error)
    return (
      <ErrorState
        label={t('retry')}
        retry={() => {
          void profile.refetch();
          if (p) void photos.refetch();
        }}
      >
        {['DENIED', 'NOT_FOUND'].includes(error.message) ? t('denied') : t('error')}
      </ErrorState>
    );
  if (!p || (!photos.data && screen !== 'edit')) return <Skeleton label={t('loading')} />;
  const items = photos.data ?? [],
    avatar = items.find((x) => !x.slot),
    gallery = items.filter((x) => x.slot);
  const cosmetics = new Set(p.cosmetics);
  const cosmeticsCopy = economyCopy[locale];
  const back = <Link href="/profile/me">{t('p.back')}</Link>;
  return (
    <div className="portrait" data-profile-theme={p.theme}>
      {screen === 'edit' ? (
        <>
          {back}
          <Edit p={p} />
        </>
      ) : screen === 'gallery' ? (
        <>
          {back}
          <h1>{t('p.manage')}</h1>
          <Editor photos={items} username={p.username} />
        </>
      ) : (
        <>
          <Card
            className={
              p.plusAppearance
                ? 'identity cosmetic-theme-plus'
                : cosmetics.has('cairo_night')
                  ? 'identity cosmetic-theme-night'
                  : 'identity'
            }
          >
            <div
              className={
                cosmetics.has('nile_frame') ? 'identityRow cosmetic-frame-nile' : 'identityRow'
              }
            >
              {avatar ? (
                <div><Photo row={avatar} />{!p.self && <Report username={p.username} source="photo" photoId={avatar.assetId} />}</div>
              ) : (
                <bdi className="initial">{Array.from(p.displayName)[0]}</bdi>
              )}
              <div>
                <h1>
                  <bdi>{p.displayName}</bdi>
                </h1>
                <bdi dir="ltr">@{p.username}</bdi>
                {p.plusAppearance && (
                  <p className="profile-decoration">{paymentCopy[locale].title.plus}</p>
                )}
                {cosmetics.has('hibiscus_badge') && (
                  <p className="profile-decoration">{cosmeticsCopy.products.hibiscus_badge.name}</p>
                )}
              </div>
            </div>
            {cosmetics.has('gathering_stickers') && (
              <div
                className="profile-stickers"
                role="img"
                aria-label={cosmeticsCopy.products.gathering_stickers.name}
              >
                <span aria-hidden="true">☕</span>
                <span aria-hidden="true">🌙</span>
                <span aria-hidden="true">🎲</span>
              </div>
            )}
            {p.bio && <p dir="auto">{p.bio}</p>}
            {!p.self && <><Report username={p.username} source="profile" /><Report username={p.username} source="account" /></>}
            <div className="facts">
              {(
                [
                  'city',
                  'age',
                  'gender',
                  'title',
                  'friends',
                  'games',
                  'wins',
                  'level',
                  'xp',
                  'joined',
                  'lastSeen',
                ] as const
              ).map((k) =>
                p[k] !== undefined && p[k] !== '' ? (
                  <span key={k}>
                    {t(('p.' + k) as `p.${typeof k}`)}{' '}
                    <bdi>
                      {k === 'joined' || k === 'lastSeen'
                        ? new Date(p[k]!).toLocaleDateString(locale)
                        : p[k]}
                    </bdi>
                  </span>
                ) : null,
              )}
            </div>
            <div className="facts">
              {p.interests?.map((v, i) => (
                <bdi key={i}>{v}</bdi>
              ))}
            </div>
            {p.self && (
              <div className="choices">
                <Link className="button" href="/profile/edit">
                  {t('p.edit')}
                </Link>
                <Link href="/profile/gallery">{t('p.manage')}</Link>
                <Link href="/inventory">{cosmeticsCopy.titles.inventory}</Link>
                <Link href="/settings">{t('settings')}</Link>
              </div>
            )}
          </Card>
          <h2>{t(p.self ? 'p.gallery' : 'p.publicGallery')}</h2>
          {gallery.length ? (
            <div className="photoGrid">
              {gallery.map((row) => (
                <figure key={row.assetId}>
                  <Photo row={row} />
                  <figcaption dir="auto">{row.caption}</figcaption>
                  {!p.self && <Report username={p.username} source="photo" photoId={row.assetId} />}
                </figure>
              ))}
            </div>
          ) : (
            <EmptyState>{t('p.none')}</EmptyState>
          )}
        </>
      )}
    </div>
  );
}
export function Report({ username, source, photoId }: {
  username: string; source: 'profile' | 'account' | 'photo'; photoId?: string;
}) {
  const locale = useContext(LocaleContext);
  const t = useText();
  const c = chatCopy[locale];
  const online = useOnline();
  const [requestId] = useState(clientId);
  const [reason, setReason] = useState<(typeof reportReason.options)[number]>('spam');
  const report = useMutation({
    mutationFn: () => source === 'photo' && photoId
      ? profiles.reportPhoto(username, photoId, { requestId, reason })
      : profiles.reportProfile(username, { source: source === 'account' ? 'account' : 'profile', requestId, reason }),
  });
  const label = t(source === 'photo' ? 'p.reportPhoto' : source === 'account' ? 'p.reportAccount' : 'p.reportProfile');
  if (report.isSuccess) return <Toast>{c.reportSent}</Toast>;
  return <details><summary>{label}</summary><form onSubmit={(event) => { event.preventDefault(); if (online) report.mutate(); }}>
    <label>{c.reportReason}<select value={reason} onChange={(event) => setReason(reportReason.parse(event.target.value))}>
      {reportReason.options.map((value) => <option key={value} value={value}>{c[value]}</option>)}
    </select></label>
    <Button type="submit" disabled={!online || report.isPending}>{label}</Button>
    <ChatFeedback failure={report.error} retry={() => { if (online) report.mutate(); }} />
  </form></details>;
}
export function Photo({ row }: { row: GalleryView[number] }) {
  const t = useText(),
    [failed, setFailed] = useState(false);
  const compact = useContext(ShellPreferences)?.dataSaver ?? false;
  const variant = row.slot === 0 ? 'profile' : compact ? 'thumbnail' : 'display';
  const link = useQuery({
    queryKey: ['profile', 'photo', row.assetId, variant],
    queryFn: () => profiles.link(row.assetId, variant),
    refetchInterval: 90000,
  });
  if (link.error || failed)
    return (
      <Button
        onClick={() => {
          setFailed(false);
          void link.refetch();
        }}
      >
        {t('retry')}
      </Button>
    );
  return link.data ? (
    <Image
      unoptimized
      src={link.data.url}
      width={512}
      height={512}
      alt={row.caption || t(row.slot ? 'p.gallery' : 'p.avatar')}
      onError={() => setFailed(true)}
    />
  ) : (
    <Skeleton label={t('loading')} />
  );
}
export function Options() {
  const t = useText();
  return (
    <>
      {(['PRIVATE', 'PUBLIC', 'FRIENDS'] as const).map((k) => (
        <option key={k} value={k}>
          {t(`p.${k}`)}
        </option>
      ))}
    </>
  );
}
function Edit({ p }: { p: ProfileView }) {
  const t = useText(),
    client = useQueryClient();
  const { register, handleSubmit } = useForm<
    Pick<
      ProfilePatch,
      'privateName' | 'displayName' | 'bio' | 'city' | 'gender' | 'theme' | 'audience' | 'fields'
    > & { tags: string }
  >({
    defaultValues: {
      displayName: p.displayName,
      privateName: p.privateName,
      bio: p.bio,
      city: p.city,
      gender: p.gender,
      theme: p.theme,
      audience: p.audience,
      fields: p.fields,
      tags: p.interests?.join(', '),
    },
  });
  const save = useMutation({
    mutationFn: profiles.patch,
    onSuccess: (data) => client.setQueryData(['profile', 'user', undefined], data),
  });
  const submit = handleSubmit(({ tags, ...form }) =>
    save.mutate({
      ...form,
      interests: tags
        .split(/[,،]/)
        .map((v) => v.trim())
        .filter(Boolean),
    }),
  );
  return (
    <form onSubmit={submit}>
      <h1>{t('p.edit')}</h1>
      <Card>
        {(['displayName', 'privateName', 'city', 'gender'] as const).map((k) => (
          <label key={k}>
            {t(`p.${k}`)}
            <Input
              {...register(k)}
              required={k.endsWith('Name')}
              maxLength={{ displayName: 60, privateName: 120, gender: 40, city: 80 }[k]}
            />
          </label>
        ))}
        <label>
          {t('p.bio')}
          <textarea dir="auto" maxLength={500} {...register('bio')} />
        </label>
        <label>
          {t('p.interests')}
          <Input {...register('tags')} />
        </label>
        <label>
          {t('p.theme')}
          <select {...register('theme')}>
            {(['system', 'light', 'dark'] as const).map((v) => (
              <option key={v} value={v}>
                {t(v)}
              </option>
            ))}
          </select>
        </label>
      </Card>
      <Card>
        <h2 id="profile-visibility">{t('p.visibility')}</h2>
        <label>
          {t('p.audience')}
          <select {...register('audience')}>
            <Options />
          </select>
        </label>
        {(
          [
            'bio',
            'age',
            'gender',
            'city',
            'interests',
            'avatar',
            'gallery',
            'joined',
            'friends',
            'friendsList',
            'games',
            'wins',
            'title',
            'level',
            'xp',
            'lastSeen',
          ] as const
        ).map((k) => (
          <label className="privacy" key={k}>
            {t(`p.${k}`)}
            <select {...register(`fields.${k}`)}>
              <Options />
            </select>
          </label>
        ))}
      </Card>
      {save.isError && (
        <ErrorState label={t('retry')} retry={() => void submit()}>
          {profilePatch.safeParse(save.variables).success ? t('error') : t('p.invalid')}
        </ErrorState>
      )}
      {save.isSuccess && <Toast>{t('p.saved')}</Toast>}
      <Button type="submit" disabled={save.isPending}>
        {t('p.save')}
      </Button>
    </form>
  );
}
