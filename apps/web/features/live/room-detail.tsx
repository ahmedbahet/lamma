'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { liveRooms, social } from '@lamma/api-client';
import { Button, Card, EmptyState } from '@lamma/ui';
import { socialRoomRole, type SocialRoomAction, type SocialRoomRole } from '@lamma/validation';
import { clientId, useOnline } from '../messaging/common';
import { LiveFeedback, LiveState, useLiveCopy, useLiveFeatures } from './common';
import { MediaPanel } from './media';
import { RoomActivity, useRoomSend } from './room-activity';
import { RoomLinks } from './rooms-directory';

type RoomView = Awaited<ReturnType<typeof liveRooms.detail>>;
type Person = RoomView['members'][number];
const detailKey = (id: string) => ['rooms', 'detail', id] as const;
const rank = ['LISTENER', 'SPEAKER', 'MODERATOR', 'CO_HOST', 'HOST'];

export function RoomScreen({ id }: { id: string }) {
  const { voice_rooms: enabled } = useLiveFeatures();
  const query = useQuery({
    queryKey: detailKey(id),
    queryFn: () => liveRooms.detail(id),
    enabled,
    retry: false,
    refetchInterval: (query) => (query.state.data?.endedAt ? false : 3000),
  });
  return (
    <section className="live-screen">
      {enabled && <RoomLinks />}
      <LiveState
        loading={enabled && query.isPending}
        error={enabled ? query.error : Error('DENIED')}
        retry={() => void query.refetch()}
      >
        {query.data && <RoomBody room={query.data} />}
      </LiveState>
    </section>
  );
}

function RoomBody({ room }: { room: RoomView }) {
  const c = useLiveCopy();
  const online = useOnline();
  const cache = useQueryClient();
  const [media, setMedia] = useState(false);
  const [hand, setHand] = useState(false);
  const [gameRoom, setGameRoom] = useState('');
  const gameKey = useRef('');
  const chat = useRoomSend(room.id);
  const refresh = () => void cache.invalidateQueries({ queryKey: ['rooms'] });
  const register = useMutation({
    mutationFn: () => liveRooms.register(room.id),
    onSuccess: refresh,
  });
  const action = useMutation({
    mutationFn: (input: SocialRoomAction) => liveRooms.act(room.id, input),
    onSuccess: ({ gameRoomId }, input) => {
      if (input.op === 'leave' || input.op === 'end') {
        setMedia(false);
        setHand(false);
      }
      if (input.op === 'requestSpeaker' || input.op === 'cancelSpeaker')
        setHand(input.op === 'requestSpeaker');
      if (gameRoomId) {
        gameKey.current = '';
        setGameRoom(gameRoomId);
        if (room.chatEnabled)
          chat.mutate({ clientId: clientId(), content: { kind: 'GAME_INVITE', gameRoomId } });
      }
      refresh();
    },
    onError: refresh,
  });
  const busy = !online || action.isPending;
  const owner = room.role === 'HOST';
  const staff = !!room.role && rank.indexOf(room.role) >= rank.indexOf('MODERATOR');
  const hostTeam = owner || room.role === 'CO_HOST';
  const future = !!room.startsAt && Date.parse(room.startsAt) > Date.now();
  const needsRegistration = !!room.startsAt && !room.registered && !owner;
  const canJoin =
    !room.endedAt && !future && !needsRegistration && (!room.locked || room.joined || owner);
  function play() {
    action.mutate({
      op: 'game',
      game: {
        requestId: (gameKey.current ||= clientId()),
        slug: 'egyptian-trivia',
        version: '1',
        kind: 'PRIVATE_CASUAL',
        settings: {
          limit: 8,
          rounds: 10,
          timerMs: 15000,
          categories: [],
          difficulty: 'easy',
          spectators: false,
          chat: false,
        },
      },
    });
  }
  return (
    <>
      <div>
        <h1 dir="auto">{room.title}</h1>
        {room.description && <p dir="auto">{room.description}</p>}
        <p>
          {c.kinds[room.kind]} · {room.language === 'ar-EG' ? c.arabic : c.english}
        </p>
        <p>
          {c.host} <bdi>{room.owner.displayName}</bdi>
        </p>
        <p className="live-counts">
          {c.speakers} {room.speakers}/{room.maxSpeakers} · {c.listeners} {room.listeners}/
          {room.maxListeners}
        </p>
        {room.startsAt && (
          <time dateTime={room.startsAt}>{new Date(room.startsAt).toLocaleString()}</time>
        )}
      </div>
      {room.endedAt ? (
        <p role="status">{c.roomEnded}</p>
      ) : (
        <>
          <div className="live-actions">
            {canJoin && !media && (
              <Button type="button" disabled={!online} onClick={() => setMedia(true)}>
                {c.join}
              </Button>
            )}
            {room.locked && <span>{c.locked}</span>}
            {needsRegistration && (
              <Button
                type="button"
                disabled={!online || register.isPending}
                onClick={() => register.mutate()}
              >
                {c.register}
              </Button>
            )}
            {room.registered && <span role="status">{c.registered}</span>}
            {room.joined && (
              <Button type="button" disabled={busy} onClick={() => action.mutate({ op: 'leave' })}>
                {c.leave}
              </Button>
            )}
          </div>
          {(media || room.joined) && (
            <LiveFeedback
              error={action.error || register.error || chat.error}
              saved={action.isSuccess}
            />
          )}
          {media && (
            <MediaPanel
              id={room.id}
              scope="room"
              people={room.members}
              microphone={room.role !== null && room.role !== 'LISTENER'}
              video={false}
            />
          )}
          {(owner || (room.joined && staff)) && (
            <div className="live-actions">
              {room.joined && hostTeam && (
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => action.mutate({ op: 'lock', enabled: !room.locked })}
                >
                  {room.locked ? c.unlock : c.lock}
                </Button>
              )}
              {room.joined && staff && (
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => action.mutate({ op: 'chat', enabled: !room.chatEnabled })}
                >
                  {room.chatEnabled ? c.closeChat : c.openChat}
                </Button>
              )}
              {room.joined && hostTeam && (
                <Button type="button" disabled={busy} onClick={play}>
                  {c.play}
                </Button>
              )}
              {gameRoom && <Link href={'/game-room/' + gameRoom}>{c.joinGame}</Link>}
              {owner && (
                <Button type="button" disabled={busy} onClick={() => action.mutate({ op: 'end' })}>
                  {c.endRoom}
                </Button>
              )}
            </div>
          )}
          {owner && <InviteFriend id={room.id} />}
          {room.joined && (
            <>
              {room.role === 'LISTENER' && (
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => action.mutate({ op: hand ? 'cancelSpeaker' : 'requestSpeaker' })}
                >
                  {hand ? c.lower : c.raise}
                </Button>
              )}
              <Card className="live-feed">
                <h2>{c.audience}</h2>
                {!room.members.length ? (
                  <EmptyState>{c.emptyAudience}</EmptyState>
                ) : (
                  <ul className="live-list">
                    {room.members.map((person) => (
                      <li key={person.id}>
                        <bdi>{person.displayName}</bdi> <span>{c.roles[person.role]}</span>
                        {staff &&
                          room.role &&
                          rank.indexOf(room.role) > rank.indexOf(person.role) && (
                            <Moderation
                              person={person}
                              owner={owner}
                              requested={room.requests.some(({ id }) => id === person.id)}
                              disabled={busy}
                              run={action.mutate}
                            />
                          )}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <RoomActivity id={room.id} chatEnabled={room.chatEnabled} />
              <ReportRoom id={room.id} />
            </>
          )}
          {!media && !room.joined && (
            <LiveFeedback error={action.error || register.error} saved={action.isSuccess} />
          )}
        </>
      )}
    </>
  );
}

function Moderation({
  person,
  owner,
  requested,
  disabled,
  run,
}: {
  person: Person;
  owner: boolean;
  requested: boolean;
  disabled: boolean;
  run: (action: SocialRoomAction) => void;
}) {
  const c = useLiveCopy();
  return (
    <details>
      <summary>{c.role}</summary>
      <div className="live-actions">
        {requested && (
          <Button
            type="button"
            disabled={disabled}
            onClick={() => run({ op: 'approve', userId: person.id })}
          >
            {c.approve}
          </Button>
        )}
        <Button
          type="button"
          disabled={disabled}
          onClick={() => run({ op: 'mute', userId: person.id })}
        >
          {c.muteSpeaker}
        </Button>
        <Button
          type="button"
          disabled={disabled}
          onClick={() => run({ op: 'remove', userId: person.id })}
        >
          {c.remove}
        </Button>
        <Button
          type="button"
          disabled={disabled}
          onClick={() => run({ op: 'ban', userId: person.id })}
        >
          {c.ban}
        </Button>
        {owner && (
          <>
            <label>
              {c.role}{' '}
              <select
                disabled={disabled}
                value={person.role}
                onChange={(event) => {
                  const role = socialRoomRole.parse(event.target.value) as Exclude<
                    SocialRoomRole,
                    'HOST'
                  >;
                  run({ op: 'role', role, userId: person.id });
                }}
              >
                {socialRoomRole.options
                  .filter((role) => role !== 'HOST')
                  .map((role) => (
                    <option key={role} value={role}>
                      {c.roles[role]}
                    </option>
                  ))}
              </select>
            </label>
            <Button
              type="button"
              disabled={disabled}
              onClick={() => run({ op: 'transfer', userId: person.id })}
            >
              {c.transfer}
            </Button>
          </>
        )}
      </div>
    </details>
  );
}

function InviteFriend({ id }: { id: string }) {
  const c = useLiveCopy();
  const online = useOnline();
  const [userId, setUserId] = useState('');
  const friends = useQuery({
    queryKey: ['rooms', 'friends'],
    queryFn: () => social.friends(),
    retry: false,
  });
  const invite = useMutation({ mutationFn: () => liveRooms.invite(id, userId) });
  return (
    <LiveState
      loading={friends.isPending}
      error={friends.error}
      retry={() => void friends.refetch()}
    >
      {!!friends.data?.items.some(({ peer }) => peer) && (
        <div className="live-actions">
          <label>
            {c.invite}{' '}
            <select value={userId} onChange={(event) => setUserId(event.target.value)}>
              <option value="">{c.select}</option>
              {friends.data.items
                .filter(({ peer }) => peer)
                .map(({ userId, peer }) => (
                  <option key={userId} value={userId} dir="auto">
                    {peer?.displayName}
                  </option>
                ))}
            </select>
          </label>
          <Button
            type="button"
            disabled={!userId || !online || invite.isPending}
            onClick={() => invite.mutate()}
          >
            {c.invite}
          </Button>
          <LiveFeedback error={invite.error} saved={invite.isSuccess} />
        </div>
      )}
    </LiveState>
  );
}

function ReportRoom({ id }: { id: string }) {
  const c = useLiveCopy();
  const online = useOnline();
  const [reason, setReason] = useState('spam');
  const report = useMutation({ mutationFn: () => liveRooms.report(id, reason) });
  return (
    <details>
      <summary>{c.report}</summary>
      <div className="live-actions">
        <label>
          {c.reason}{' '}
          <select value={reason} onChange={(event) => setReason(event.target.value)}>
            {Object.entries(c.reasons).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <Button
          type="button"
          disabled={!online || report.isPending}
          onClick={() => report.mutate()}
        >
          {c.report}
        </Button>
        <LiveFeedback error={report.error} saved={report.isSuccess} />
      </div>
    </details>
  );
}
