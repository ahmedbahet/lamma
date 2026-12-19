'use client';
import { useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { social, profiles, games, payments } from '@lamma/api-client';
import { chatCopy, paymentCopy, socialCopy } from '@lamma/localization';
import { Button, Card, Input, Skeleton, EmptyState, ErrorState, Toast } from '@lamma/ui';
import { reportReason, type CommunityIntent, type CommunityPostCreate } from '@lamma/validation';
import { LocaleContext } from '../shell';
import { uploadImage as upload } from '../profile/upload-image';
import './social.css';

type Screen =
  | 'discover'
  | 'people'
  | 'friends'
  | 'blocked'
  | 'requests'
  | 'communities'
  | 'create'
  | 'community'
  | 'search';
const uuid = () => {
  const time = Date.now().toString(16).padStart(12, '0'),
    id = crypto.randomUUID();
  return time.slice(0, 8) + '-' + time.slice(8) + '-7' + id.slice(15);
};
function useCopy() {
  return socialCopy[useContext(LocaleContext)];
}
export function SocialPage({
  screen,
  id,
  paymentsEnabled = false,
}: {
  screen: Screen;
  id?: string;
  paymentsEnabled?: boolean;
}) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <Content screen={screen} id={id} paymentsEnabled={paymentsEnabled} />
    </QueryClientProvider>
  );
}
function Content({
  screen,
  id,
  paymentsEnabled,
}: {
  screen: Screen;
  id?: string;
  paymentsEnabled: boolean;
}) {
  const c = useCopy();
  return (
    <div className="social">
      <nav aria-label={c.discover} className="social-nav">
        {(
          [
            ['/discover', c.discover],
            ['/people', c.people],
            ['/friends', c.friends],
            ['/friends/requests', c.requests],
            ['/communities', c.communities],
            ['/search', c.search],
          ] as const
        ).map(([href, label]) => (
          <Link key={href} href={href}>
            {label}
          </Link>
        ))}
      </nav>
      {screen === 'discover' || screen === 'people' ? (
        <People paymentsEnabled={paymentsEnabled} />
      ) : screen === 'friends' ? (
        <Friends />
      ) : screen === 'blocked' ? (
        <><h1>{c.blocked}</h1><BlockedAccounts /></>
      ) : screen === 'requests' ? (
        <Requests />
      ) : screen === 'communities' ? (
        <Communities />
      ) : screen === 'create' ? (
        <CreateCommunity />
      ) : screen === 'community' && id ? (
        <Community id={id} />
      ) : (
        <Search />
      )}
    </div>
  );
}
export function State({
  loading,
  error,
  retry,
  children,
}: {
  loading: boolean;
  error: Error | null;
  retry: () => void;
  children: React.ReactNode;
}) {
  const c = useCopy();
  if (loading) return <Skeleton label={c.loading} />;
  if (error)
    return (
      <ErrorState label={c.retry} retry={retry}>
        {['DENIED', 'NOT_FOUND'].includes(error.message) ? c.denied : c.error}
      </ErrorState>
    );
  return children;
}
function useAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['social'] }),
  });
}
function Feedback({ action }: { action: ReturnType<typeof useAction> }) {
  const c = useCopy();
  return (
    <>
      {action.isSuccess && <Toast>{c.success}</Toast>}
      {action.error && (
        <ErrorState
          label={c.retry}
          retry={() => action.variables && action.mutate(action.variables)}
        >
          {c.error}
        </ErrorState>
      )}
    </>
  );
}
function Person({ id, name, username }: { id: string; name?: string; username?: string }) {
  const c = useCopy();
  return (
    <div>
      <strong dir="auto">{name ?? c.user}</strong>
      {username ? (
        <Link href={'/u/' + encodeURIComponent(username)}>
          {' '}
          <bdi>@{username}</bdi>
        </Link>
      ) : (
        <small>
          {' '}
          <bdi>{id.slice(0, 8)}</bdi>
        </small>
      )}
    </div>
  );
}
function People({ paymentsEnabled }: { paymentsEnabled: boolean }) {
  const c = useCopy(),
    action = useAction();
  const { minMutual } = paymentCopy[useContext(LocaleContext)];
  const billing = useQuery({
    queryKey: ['payments', 'billing'],
    queryFn: payments.billing,
    enabled: paymentsEnabled,
  });
  const advanced = !!billing.data?.benefits.includes('advanced_discovery_filters');
  const { register, handleSubmit } = useForm<{
    interest: string;
    language: string;
    governorate: string;
    game: string;
    minMutualFriends?: string;
  }>();
  const [filter, setFilter] = useState({
    interest: '',
    language: '',
    governorate: '',
    game: '',
    minMutualFriends: '',
  });
  const [cursor, setCursor] = useState<string | undefined>();
  const query = useQuery({
    queryKey: ['social', 'people', filter, cursor, advanced],
    queryFn: () =>
      social.discover({
        ...filter,
        interest: filter.interest || undefined,
        language: filter.language || undefined,
        governorate: filter.governorate || undefined,
        game: filter.game || undefined,
        minMutualFriends:
          advanced && filter.minMutualFriends ? Number(filter.minMutualFriends) : undefined,
        limit: 20,
        cursor,
      }),
  });
  return (
    <>
      <h1>{c.discover}</h1>
      <form
        className="social-form"
        onSubmit={handleSubmit((v) => {
          setCursor(undefined);
          setFilter({ ...v, minMutualFriends: v.minMutualFriends ?? '' });
        })}
      >
        {(['interest', 'language', 'governorate', 'game'] as const).map((k) => (
          <label key={k}>
            {c[k]}
            <Input {...register(k)} maxLength={80} />
          </label>
        ))}
        {advanced && (
          <label>
            {minMutual}
            <Input type="number" min={1} max={25} step={1} {...register('minMutualFriends')} />
          </label>
        )}
        <Button type="submit">{c.filter}</Button>
      </form>
      <Preferences />
      <Feedback action={action} />
      <State loading={query.isLoading} error={query.error} retry={() => void query.refetch()}>
        {query.data?.data.length ? (
          query.data.data.map((p) => (
            <Card key={p.userId}>
              <Person id={p.userId} name={p.displayName} username={p.username} />
              <p dir="auto">{p.interests.join(' · ')}</p>
              <Button
                onClick={() => {
                  const requestId = uuid();
                  action.mutate(() => social.request({ userId: p.userId, requestId }));
                }}
              >
                {c.request}
              </Button>{' '}
              <Button onClick={() => action.mutate(() => social.block(p.userId))}>{c.block}</Button>
            </Card>
          ))
        ) : (
          <EmptyState>{c.empty}</EmptyState>
        )}
        {query.data?.nextCursor && (
          <Button onClick={() => setCursor(query.data!.nextCursor!)}>{c.more}</Button>
        )}
      </State>
    </>
  );
}
function Preferences() {
  const c = useCopy(),
    action = useAction();
  const q = useQuery({ queryKey: ['social', 'preferences'], queryFn: social.preferences });
  const { register, handleSubmit, reset } = useForm<{
    language: string;
    governorate: string;
    games: string;
    disclosed: boolean;
  }>();
  useEffect(() => {
    if (q.data) reset({ ...q.data, games: q.data.games.join(', ') });
  }, [q.data, reset]);
  return (
    <details>
      <summary>{c.settings}</summary>
      <State loading={q.isLoading} error={q.error} retry={() => void q.refetch()}>
        <form
          className="social-form"
          onSubmit={handleSubmit((v) =>
            action.mutate(() =>
              social.setPreferences({
                ...v,
                games: v.games
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              }),
            ),
          )}
        >
          <label>
            {c.language}
            <Input {...register('language')} />
          </label>
          <label>
            {c.governorate}
            <Input {...register('governorate')} />
          </label>
          <label>
            {c.games}
            <Input {...register('games')} />
          </label>
          <label>
            <input type="checkbox" {...register('disclosed')} /> {c.disclosed}
          </label>
          <Button type="submit">{c.save}</Button>
        </form>
        <Feedback action={action} />
      </State>
    </details>
  );
}
function Friends() {
  const c = useCopy(),
    action = useAction();
  const [cursor, setCursor] = useState<string>();
  const q = useQuery({
    queryKey: ['social', 'friends', cursor],
    queryFn: () => social.friends(cursor),
  });
  return (
    <>
      <h1>{c.friends}</h1>
      <Feedback action={action} />
      <State loading={q.isLoading} error={q.error} retry={() => void q.refetch()}>
        {q.data?.items.length ? (
          q.data.items.map((p) => (
            <Card key={p.userId}>
              <Person
                id={p.userId}
                {...(p.peer && { name: p.peer.displayName, username: p.peer.username })}
              />
              <Button onClick={() => action.mutate(() => social.remove(p.userId))}>
                {c.remove}
              </Button>{' '}
              <Button onClick={() => action.mutate(() => social.block(p.userId))}>{c.block}</Button>
            </Card>
          ))
        ) : (
          <EmptyState>{c.empty}</EmptyState>
        )}
        {q.data?.nextCursor && (
          <Button onClick={() => setCursor(q.data!.nextCursor!)}>{c.more}</Button>
        )}
      </State>
      <h2>{c.blocked}</h2>
      <BlockedAccounts />
    </>
  );
}
function BlockedAccounts() {
  const c = useCopy(), action = useAction();
  const [blockCursor, setBlockCursor] = useState<string>();
  const blocked = useQuery({
    queryKey: ['social', 'blocks', blockCursor],
    queryFn: () => social.blocks(blockCursor),
  });
  return (
    <>
      <Feedback action={action} />
      <State loading={blocked.isLoading} error={blocked.error} retry={() => void blocked.refetch()}>
        {blocked.data?.items.length ? (
          blocked.data.items.map((p) => (
            <Card key={p.userId}>
              <Person id={p.userId} />
              <Button disabled={action.isPending} onClick={() => action.mutate(() => social.unblock(p.userId))}>
                {c.unblock}
              </Button>
            </Card>
          ))
        ) : (
          <EmptyState>{c.empty}</EmptyState>
        )}
        {blocked.data?.nextCursor && (
          <Button onClick={() => setBlockCursor(blocked.data!.nextCursor!)}>{c.more}</Button>
        )}
      </State>
    </>
  );
}
function Requests() {
  const c = useCopy(),
    action = useAction();
  const [cursor, setCursor] = useState<string>();
  const q = useQuery({
    queryKey: ['social', 'requests', cursor],
    queryFn: () => social.requests(cursor),
  });
  const rows = q.data?.items.filter((r) => r.status === 'PENDING') ?? [];
  return (
    <>
      <h1>{c.requests}</h1>
      <Feedback action={action} />
      <State loading={q.isLoading} error={q.error} retry={() => void q.refetch()}>
        {rows.length ? (
          rows.map((r) => (
            <Card key={r.id}>
              <Person
                id={r.incoming ? r.senderId : r.recipientId}
                {...(r.peer && { name: r.peer.displayName, username: r.peer.username })}
              />
              <p>{r.incoming ? c.incoming : c.outgoing}</p>
              {r.incoming ? (
                <>
                  <Button onClick={() => action.mutate(() => social.respond(r.id, 'accept'))}>
                    {c.accept}
                  </Button>{' '}
                  <Button onClick={() => action.mutate(() => social.respond(r.id, 'decline'))}>
                    {c.decline}
                  </Button>
                </>
              ) : (
                <Button onClick={() => action.mutate(() => social.respond(r.id, 'cancel'))}>
                  {c.cancel}
                </Button>
              )}
            </Card>
          ))
        ) : (
          <EmptyState>{c.empty}</EmptyState>
        )}
        {q.data?.nextCursor && (
          <Button onClick={() => setCursor(q.data!.nextCursor!)}>{c.more}</Button>
        )}
      </State>
    </>
  );
}
function Communities() {
  const c = useCopy(),
    action = useAction();
  const [cursor, setCursor] = useState<string>(),
    [inviteCursor, setInviteCursor] = useState<string>();
  const q = useQuery({
    queryKey: ['social', 'communities', cursor],
    queryFn: () => social.communities(cursor),
  });
  const invites = useQuery({
    queryKey: ['social', 'invites', inviteCursor],
    queryFn: () => social.invites(inviteCursor),
  });
  const { register, handleSubmit } = useForm<{ communityId: string }>();
  return (
    <>
      <h1>{c.communities}</h1>
      <Link className="button" href="/communities/create">
        {c.create}
      </Link>
      <Feedback action={action} />
      <form
        className="social-form"
        onSubmit={handleSubmit((v) =>
          action.mutate(() => social.communityAction(v.communityId, { op: 'join' })),
        )}
      >
        <label>
          {c.communityId}
          <Input required {...register('communityId')} />
        </label>
        <Button type="submit">{c.requestJoin}</Button>
      </form>
      <h2>{c.invites}</h2>
      <State loading={invites.isLoading} error={invites.error} retry={() => void invites.refetch()}>
        {invites.data?.items.length ? (
          invites.data.items.map((v) => (
            <Card key={v.id}>
              <Person id={v.senderId} />
              <Button
                onClick={() =>
                  action.mutate(() =>
                    social.communityAction(v.communityId, { op: 'acceptInvite', inviteId: v.id }),
                  )
                }
              >
                {c.accept}
              </Button>
            </Card>
          ))
        ) : (
          <EmptyState>{c.empty}</EmptyState>
        )}
        {invites.data?.nextCursor && (
          <Button onClick={() => setInviteCursor(invites.data!.nextCursor!)}>{c.more}</Button>
        )}
      </State>
      <State loading={q.isLoading} error={q.error} retry={() => void q.refetch()}>
        {q.data?.items.length ? (
          q.data.items.map((v) => (
            <Card key={v.id}>
              <Link href={'/community/' + v.id}>
                <strong dir="auto">{v.name}</strong>
              </Link>
              <p dir="auto">{v.description}</p>
            </Card>
          ))
        ) : (
          <EmptyState>{c.empty}</EmptyState>
        )}
        {q.data?.nextCursor && (
          <Button onClick={() => setCursor(q.data!.nextCursor!)}>{c.more}</Button>
        )}
      </State>
    </>
  );
}
function CreateCommunity() {
  const c = useCopy(),
    action = useAction();
  const { register, handleSubmit } = useForm<{
    name: string;
    description: string;
    category: string;
    language: string;
    rules: string;
    visibility: 'PUBLIC' | 'PRIVATE';
  }>({
    defaultValues: {
      visibility: 'PUBLIC',
      name: '',
      description: '',
      category: '',
      language: '',
      rules: '',
    },
  });
  const [created, setCreated] = useState<string>();
  const [image, setImage] = useState<File>(),
    [cover, setCover] = useState<File>();
  return (
    <>
      <h1>{c.create}</h1>
      <form
        className="social-form"
        onSubmit={handleSubmit((v) => {
          const requestId = uuid();
          let imageUpload: Promise<string> | undefined, coverUpload: Promise<string> | undefined;
          action.mutate(async () => {
            const result = await social.createCommunity({
              ...v,
              requestId,
              imageId: image
                ? await (imageUpload ??= upload(image).catch((e) => {
                    imageUpload = undefined;
                    throw e;
                  }))
                : null,
              coverId: cover
                ? await (coverUpload ??= upload(cover).catch((e) => {
                    coverUpload = undefined;
                    throw e;
                  }))
                : null,
            });
            setCreated(result.id);
            return result;
          });
        })}
      >
        {(['name', 'description', 'category', 'language', 'rules'] as const).map((k) => (
          <label key={k}>
            {c[k]}
            <Input required={k === 'name'} {...register(k)} />
          </label>
        ))}
        <label>
          {c.visibility}
          <select {...register('visibility')}>
            <option value="PUBLIC">{c.public}</option>
            <option value="PRIVATE">{c.private}</option>
          </select>
        </label>
        <label>
          {c.communityImage}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/heic,.heic"
            onChange={(e) => setImage(e.target.files?.[0])}
          />
        </label>
        <label>
          {c.communityCover}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/heic,.heic"
            onChange={(e) => setCover(e.target.files?.[0])}
          />
        </label>
        <Button type="submit">{c.create}</Button>
      </form>
      <Feedback action={action} />
      {created && <Link href={'/community/' + created}>{c.communities}</Link>}
    </>
  );
}
function Search() {
  const c = useCopy(),
    locale = useContext(LocaleContext);
  const action = useAction();
  const router = useRouter();
  const { register, handleSubmit } = useForm<{ q: string }>();
  const [term, setTerm] = useState('');
  const [category, setCategory] = useState<'users' | 'games' | 'communities' | 'rooms'>();
  const [cursor, setCursor] = useState<string>();
  const q = useQuery({
    queryKey: ['social', 'search', term, locale, category, cursor],
    enabled: term.length >= 2,
    queryFn: () => social.search({ q: term, limit: 20, locale, category, cursor }),
  });
  return (
    <>
      <h1>{c.search}</h1>
      <form
        className="social-form"
        onSubmit={handleSubmit((v) => {
          setCategory(undefined);
          setCursor(undefined);
          setTerm(v.q.trim());
        })}
      >
        <label>
          {c.search}
          <Input minLength={2} maxLength={100} required {...register('q')} />
        </label>
        <Button type="submit">{c.search}</Button>
      </form>
      <Feedback action={action} />
      {term && (
        <State loading={q.isLoading} error={q.error} retry={() => void q.refetch()}>
          {category && (
            <Button
              onClick={() => {
                setCategory(undefined);
                setCursor(undefined);
              }}
            >
              {c.results}
            </Button>
          )}
          {q.data &&
            (['users', 'games', 'communities', 'rooms'] as const)
              .filter((kind) => !category || kind === category)
              .map((kind) => (
                <section key={kind}>
                  <h2>{kind === 'users' ? c.people : c[kind]}</h2>
                  {q.data![kind].items.length ? (
                    q.data![kind].items.map((item) => (
                      <Card key={item.id}>
                        {kind === 'rooms' ? (
                          <Button
                            onClick={() =>
                              action.mutate(async () => {
                                await games.room(item.id, { op: 'join' });
                                router.push('/game-room/' + item.id);
                              })
                            }
                          >
                            <span dir="auto">{item.label}</span> · {c.join}
                          </Button>
                        ) : (
                          <Link
                            href={
                              kind === 'users'
                                ? '/u/' + encodeURIComponent(item.secondary ?? '')
                                : kind === 'communities'
                                  ? '/community/' + item.id
                                  : kind === 'games'
                                    ? '/games/' + encodeURIComponent(item.secondary ?? '')
                                    : '/game-room/' + item.id
                            }
                          >
                            <span dir="auto">{item.label}</span>
                          </Link>
                        )}
                        {kind === 'users' && (
                          <>
                            <Button
                              onClick={() => {
                                const requestId = uuid();
                                action.mutate(() => social.request({ userId: item.id, requestId }));
                              }}
                            >
                              {c.request}
                            </Button>{' '}
                            <Button onClick={() => action.mutate(() => social.block(item.id))}>
                              {c.block}
                            </Button>
                          </>
                        )}
                      </Card>
                    ))
                  ) : (
                    <EmptyState>{c.empty}</EmptyState>
                  )}
                  {q.data![kind].nextCursor && (
                    <Button
                      onClick={() => {
                        setCategory(kind);
                        setCursor(q.data![kind].nextCursor!);
                      }}
                    >
                      {c.more}
                    </Button>
                  )}
                </section>
              ))}
        </State>
      )}
    </>
  );
}
function Community({ id }: { id: string }) {
  const c = useCopy(),
    action = useAction(),
    q = useQuery({ queryKey: ['social', 'community', id], queryFn: () => social.community(id) });
  const [postCursor, setPostCursor] = useState<string>(),
    [requestCursor, setRequestCursor] = useState<string>();
  const posts = useQuery({
    queryKey: ['social', 'posts', id, postCursor],
    queryFn: () => social.posts(id, postCursor),
    enabled: !!q.data?.role,
  });
  const moderators = ['OWNER', 'ADMIN', 'MODERATOR'].includes(q.data?.role ?? '');
  const requests = useQuery({
    queryKey: ['social', 'communityRequests', id, requestCursor],
    queryFn: () => social.communityRequests(id, requestCursor),
    enabled: moderators,
  });
  const { register, handleSubmit } = useForm<{ userId: string }>();
  const command = (input: CommunityIntent) =>
    action.mutate(() => social.communityAction(id, input));
  return (
    <State loading={q.isLoading} error={q.error} retry={() => void q.refetch()}>
      {q.data && (
        <>
          <h1 dir="auto">{q.data.name}</h1>
          {q.data.coverId && q.data.role && (
            <SocialPhoto id={q.data.coverId} label={c.communityCover} />
          )}
          {q.data.imageId && q.data.role && (
            <SocialPhoto id={q.data.imageId} label={c.communityImage} />
          )}
          <p dir="auto">{q.data.description}</p>
          <p dir="auto">{q.data.rules}</p>
          <Button onClick={() => command({ op: q.data!.role ? 'leave' : 'join' })}>
            {q.data.role ? c.leave : c.join}
          </Button>
          <Feedback action={action} />
          {q.data.role && (
            <>
              <form
                className="social-form"
                onSubmit={handleSubmit((v) =>
                  command({ op: 'invite', userId: v.userId, requestId: uuid() }),
                )}
              >
                <label>
                  {c.userId}
                  <Input required {...register('userId')} />
                </label>
                <Button type="submit">{c.invite}</Button>
              </form>
              {moderators && (
                <section>
                  <h2>{c.requests}</h2>
                  <State
                    loading={requests.isLoading}
                    error={requests.error}
                    retry={() => void requests.refetch()}
                  >
                    {requests.data?.items.length ? (
                      requests.data.items.map((r) => (
                        <Card key={r.userId}>
                          <Person id={r.userId} />
                          <Button
                            onClick={() => command({ op: 'acceptRequest', userId: r.userId })}
                          >
                            {c.approve}
                          </Button>{' '}
                          <Button
                            onClick={() => command({ op: 'declineRequest', userId: r.userId })}
                          >
                            {c.decline}
                          </Button>{' '}
                          <Button onClick={() => command({ op: 'ban', userId: r.userId })}>
                            {c.ban}
                          </Button>
                        </Card>
                      ))
                    ) : (
                      <EmptyState>{c.empty}</EmptyState>
                    )}
                    {requests.data?.nextCursor && (
                      <Button onClick={() => setRequestCursor(requests.data!.nextCursor!)}>
                        {c.more}
                      </Button>
                    )}
                  </State>
                </section>
              )}
              <CommunityMembers id={id} role={q.data.role} />
              {moderators && <CommunityReports id={id} />}
              <h2>{c.posts}</h2>
              <PostForm id={id} />
              <State
                loading={posts.isLoading}
                error={posts.error}
                retry={() => void posts.refetch()}
              >
                {posts.data?.items.length ? (
                  posts.data.items.map((post) => <Post key={post.id} post={post} />)
                ) : (
                  <EmptyState>{c.empty}</EmptyState>
                )}
                {posts.data?.nextCursor && (
                  <Button onClick={() => setPostCursor(posts.data!.nextCursor!)}>{c.more}</Button>
                )}
              </State>
            </>
          )}
        </>
      )}
    </State>
  );
}
function CommunityMembers({
  id,
  role,
}: {
  id: string;
  role: 'OWNER' | 'ADMIN' | 'MODERATOR' | 'MEMBER';
}) {
  const c = useCopy(),
    action = useAction();
  const [cursor, setCursor] = useState<string>(),
    [banCursor, setBanCursor] = useState<string>();
  const q = useQuery({
    queryKey: ['social', 'members', id, cursor],
    queryFn: () => social.members(id, cursor),
  });
  const moderator = role !== 'MEMBER';
  const bans = useQuery({
    queryKey: ['social', 'bans', id, banCursor],
    queryFn: () => social.bans(id, banCursor),
    enabled: moderator,
  });
  const roles = { OWNER: c.owner, ADMIN: c.admin, MODERATOR: c.moderator, MEMBER: c.member };
  return (
    <section>
      <h2>{c.members}</h2>
      <Feedback action={action} />
      <State loading={q.isLoading} error={q.error} retry={() => void q.refetch()}>
        {q.data?.items.length ? (
          q.data.items.map((m) => (
            <Card key={m.userId}>
              <Person id={m.userId} />
              <p>{roles[m.role]}</p>
              {moderator && m.role !== 'OWNER' && (
                <Button
                  onClick={() =>
                    action.mutate(() => social.communityAction(id, { op: 'ban', userId: m.userId }))
                  }
                >
                  {c.ban}
                </Button>
              )}
              {['OWNER', 'ADMIN'].includes(role) && m.role !== 'OWNER' && (
                <label>
                  {c.role}
                  <select
                    value={m.role}
                    onChange={(e) =>
                      action.mutate(() =>
                        social.communityAction(id, {
                          op: 'role',
                          userId: m.userId,
                          role: e.target.value as 'ADMIN' | 'MODERATOR' | 'MEMBER',
                        }),
                      )
                    }
                  >
                    <option value="MEMBER">{c.member}</option>
                    <option value="MODERATOR">{c.moderator}</option>
                    {role === 'OWNER' && <option value="ADMIN">{c.admin}</option>}
                  </select>
                </label>
              )}
            </Card>
          ))
        ) : (
          <EmptyState>{c.empty}</EmptyState>
        )}
        {q.data?.nextCursor && (
          <Button onClick={() => setCursor(q.data!.nextCursor!)}>{c.more}</Button>
        )}
      </State>
      {moderator && (
        <State loading={bans.isLoading} error={bans.error} retry={() => void bans.refetch()}>
          {bans.data?.items.map((b) => (
            <Card key={b.userId}>
              <Person id={b.userId} />
              <Button
                onClick={() =>
                  action.mutate(() => social.communityAction(id, { op: 'unban', userId: b.userId }))
                }
              >
                {c.unban}
              </Button>
            </Card>
          ))}
          {bans.data?.nextCursor && (
            <Button onClick={() => setBanCursor(bans.data!.nextCursor!)}>{c.more}</Button>
          )}
        </State>
      )}
    </section>
  );
}
function CommunityReports({ id }: { id: string }) {
  const c = useCopy(),
    action = useAction();
  const [cursor, setCursor] = useState<string>();
  const q = useQuery({
    queryKey: ['social', 'reports', id, cursor],
    queryFn: () => social.reports(id, cursor),
  });
  return (
    <section>
      <h2>{c.reports}</h2>
      <Feedback action={action} />
      <State loading={q.isLoading} error={q.error} retry={() => void q.refetch()}>
        {q.data?.items.length ? (
          q.data.items.map((r) => (
            <Card key={r.id}>
              <p dir="auto">{r.reason}</p>
              <Button
                onClick={() => action.mutate(() => social.interact(r.postId, { op: 'remove' }))}
              >
                {c.removePost}
              </Button>{' '}
              <Button
                onClick={() =>
                  action.mutate(() =>
                    social.interact(r.postId, { op: 'resolveReport', reportId: r.id }),
                  )
                }
              >
                {c.resolve}
              </Button>
            </Card>
          ))
        ) : (
          <EmptyState>{c.empty}</EmptyState>
        )}
        {q.data?.nextCursor && (
          <Button onClick={() => setCursor(q.data!.nextCursor!)}>{c.more}</Button>
        )}
      </State>
    </section>
  );
}
function PostForm({ id }: { id: string }) {
  const c = useCopy(),
    action = useAction();
  const [file, setFile] = useState<File>();
  const { register, handleSubmit, watch } = useForm<{
    kind: 'TEXT' | 'PHOTO' | 'POLL' | 'GAME_INVITE';
    text: string;
    options: string;
    roomId: string;
    code: string;
  }>({ defaultValues: { kind: 'TEXT', text: '', options: '', roomId: '', code: '' } });
  const kind = watch('kind');
  return (
    <>
      <form
        className="social-form"
        onSubmit={handleSubmit((v) => {
          const requestId = uuid();
          let photoUpload: Promise<string> | undefined;
          action.mutate(async () => {
            let input: CommunityPostCreate;
            if (v.kind === 'PHOTO') {
              if (!file) throw Error('INVALID_INPUT');
              input = {
                kind: 'PHOTO',
                text: v.text,
                assetId: await (photoUpload ??= upload(file).catch((e) => {
                  photoUpload = undefined;
                  throw e;
                })),
                requestId,
              };
            } else if (v.kind === 'POLL')
              input = {
                kind: 'POLL',
                text: v.text,
                options: v.options
                  .split('\n')
                  .map((s) => s.trim())
                  .filter(Boolean),
                requestId,
              };
            else if (v.kind === 'GAME_INVITE')
              input = {
                kind: 'GAME_INVITE',
                text: v.text,
                roomId: v.roomId,
                code: v.code,
                requestId,
              };
            else input = { kind: 'TEXT', text: v.text, requestId };
            return social.post(id, input);
          });
        })}
      >
        <label>
          {c.post}
          <select {...register('kind')}>
            <option value="TEXT">{c.text}</option>
            <option value="PHOTO">{c.photo}</option>
            <option value="POLL">{c.poll}</option>
            <option value="GAME_INVITE">{c.gameInvite}</option>
          </select>
        </label>
        <label>
          {c.message}
          <textarea dir="auto" maxLength={4000} {...register('text')} />
        </label>
        {kind === 'PHOTO' && (
          <label>
            {c.photo}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/heic,.heic"
              onChange={(e) => setFile(e.target.files?.[0])}
            />
          </label>
        )}
        {kind === 'POLL' && (
          <label>
            {c.options}
            <textarea dir="auto" {...register('options')} />
          </label>
        )}
        {kind === 'GAME_INVITE' && (
          <>
            <label>
              {c.roomId}
              <Input {...register('roomId')} />
            </label>
            <label>
              {c.code}
              <Input {...register('code')} />
            </label>
          </>
        )}
        <Button type="submit" disabled={action.isPending}>
          {c.post}
        </Button>
      </form>
      <Feedback action={action} />
    </>
  );
}
function SocialPhoto({ id, label }: { id: string; label: string }) {
  const c = useCopy();
  const link = useQuery({
    queryKey: ['social', 'photo', id],
    queryFn: () => profiles.link(id, 'display'),
    refetchInterval: 90000,
  });
  if (link.error) return <Button onClick={() => void link.refetch()}>{c.retry}</Button>;
  if (!link.data) return <Skeleton label={c.loading} />;
  return (
    <Image
      src={link.data.url}
      alt={label}
      width={800}
      height={800}
      unoptimized
      className="social-photo"
    />
  );
}
function Post({ post }: { post: Awaited<ReturnType<typeof social.posts>>['items'][number] }) {
  const c = useCopy(),
    action = useAction();
  const reportCopy = chatCopy[useContext(LocaleContext)];
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState<string>();
  const details = useQuery({
    queryKey: ['social', 'post', post.id, cursor],
    queryFn: () => social.postDetails(post.id, cursor),
    enabled: open,
  });
  const { register, handleSubmit } = useForm<{ text: string; reason: string }>({
    defaultValues: { reason: 'other' },
  });
  const payload =
    typeof post.payload === 'object' && post.payload && !Array.isArray(post.payload)
      ? post.payload
      : {};
  const photoId = typeof payload.assetId === 'string' ? payload.assetId : undefined;
  const options = Array.isArray(payload.options)
    ? payload.options.filter((x): x is string => typeof x === 'string')
    : [];
  return (
    <Card>
      <Person id={post.authorId} />
      <p dir="auto">{post.text}</p>
      {photoId && <SocialPhoto id={photoId} label={c.photo} />}
      {post.kind === 'GAME_INVITE' &&
        typeof payload.roomId === 'string' &&
        typeof payload.code === 'string' && (
          <Link href={'/join/' + encodeURIComponent(payload.code)}>{c.gameInvite}</Link>
        )}
      {options.map((option, index) => (
        <Button
          key={index}
          onClick={() =>
            action.mutate(() => social.interact(post.id, { op: 'vote', option: index }))
          }
        >
          <bdi>{option}</bdi> · {c.vote}
          {details.data && ` (${details.data.votes.find((v) => v.option === index)?.count ?? 0})`}
        </Button>
      ))}
      <Button
        onClick={() =>
          action.mutate(() => social.interact(post.id, { op: 'react', reaction: 'like' }))
        }
      >
        {c.react}
      </Button>{' '}
      <Button onClick={() => setOpen(!open)}>{c.comments}</Button>
      <Feedback action={action} />
      {open && (
        <State
          loading={details.isLoading}
          error={details.error}
          retry={() => void details.refetch()}
        >
          {details.data?.comments.items.length ? (
            details.data.comments.items.map((item) => (
              <p key={item.id} dir="auto">
                {item.text}
              </p>
            ))
          ) : (
            <EmptyState>{c.empty}</EmptyState>
          )}
          {details.data?.comments.nextCursor && (
            <Button onClick={() => setCursor(details.data!.comments.nextCursor!)}>{c.more}</Button>
          )}
          <form
            onSubmit={handleSubmit((v) => {
              const requestId = uuid();
              action.mutate(() =>
                social.interact(post.id, { op: 'comment', requestId, text: v.text }),
              );
            })}
          >
            <label>
              {c.comment}
              <Input required {...register('text')} />
            </label>
            <Button type="submit">{c.comment}</Button>
          </form>
          <form
            onSubmit={handleSubmit((v) => {
              const reason = reportReason.parse(v.reason);
              const requestId = uuid();
              action.mutate(() =>
                social.interact(post.id, { op: 'report', requestId, reason }),
              );
            })}
          >
            <label>
              {c.reason}
              <select className="min-h-11" required {...register('reason')}>
                {reportReason.options.map((reason) => (
                  <option key={reason} value={reason}>{reportCopy[reason]}</option>
                ))}
              </select>
            </label>
            <Button type="submit">{c.report}</Button>
          </form>
        </State>
      )}
    </Card>
  );
}
