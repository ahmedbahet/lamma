'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { dating } from '@lamma/api-client';
import { Button, Card } from '@lamma/ui';
import { clientId, useOnline } from '../messaging/common';
import { useLiveFeatures } from '../live/common';
import { MediaPanel } from '../live/media';
import { DatingFeedback, DatingRead, datingRoute, useDatingAction, useDatingCopy } from './common';

type RoomFields = { title: string; description: string; language: 'ar-EG' | 'en' };

function RoomDirectory() {
  const { c, labels, locale, number } = useDatingCopy();
  const online = useOnline();
  const router = useRouter();
  const [cursor, setCursor] = useState<string>();
  const [creating, setCreating] = useState(false);
  const form = useForm<RoomFields>({
    defaultValues: { title: '', description: '', language: locale },
  });
  const query = useQuery({
    queryKey: ['dating', 'rooms', cursor],
    queryFn: () => dating.rooms(cursor),
    refetchInterval: 5000,
  });
  const create = useDatingAction(dating.createRoom, ({ id }) =>
    router.push(datingRoute('rooms/' + id)),
  );
  return (
    <div className="dating-stack">
      <div className="dating-actions">
        <Button
          className="dating-secondary"
          disabled={!online}
          onClick={() => setCreating(!creating)}
        >
          {creating ? c.cancel : c.createRoom}
        </Button>
      </div>
      {creating && (
        <Card>
          <form
            className="dating-form"
            onSubmit={form.handleSubmit((values) =>
              create.mutate({ ...values, clientId: clientId() }),
            )}
          >
            <label>
              {c.roomTitle}
              <input dir="auto" required maxLength={80} {...form.register('title')} />
            </label>
            <label>
              {c.roomDescription}
              <textarea dir="auto" rows={3} maxLength={500} {...form.register('description')} />
            </label>
            <label>
              {c.language}
              <select {...form.register('language')}>
                {Object.entries(labels.languages).map(([key, label]) => (
                  <option value={key} key={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" disabled={!online || create.isPending}>
              {c.createRoom}
            </Button>
            <DatingFeedback
              pending={create.isPending}
              error={create.error}
              retry={() => create.variables && create.mutate(create.variables)}
            />
          </form>
        </Card>
      )}
      <DatingRead query={query} empty={query.data?.items.length === 0 ? c.roomsEmpty : undefined}>
        <ul className="dating-stack">
          {query.data?.items.map((room) => (
            <li key={room.id}>
              <Card>
                <div className="dating-stack">
                  <h2>
                    <bdi>{room.title}</bdi>
                  </h2>
                  <p className="dating-detail" dir="auto">
                    {room.description}
                  </p>
                  <p>
                    <bdi>{room.owner.displayName}</bdi> · {number(room.listeners + room.speakers)}
                  </p>
                  <Link className="dating-link" href={datingRoute('rooms/' + room.id)}>
                    {c.joinRoom}
                  </Link>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </DatingRead>
      {query.data?.nextCursor && (
        <Button
          className="dating-secondary"
          disabled={!online}
          onClick={() => setCursor(query.data?.nextCursor ?? undefined)}
        >
          {c.more}
        </Button>
      )}
      {cursor && (
        <Button className="dating-secondary" onClick={() => setCursor(undefined)}>
          {c.rooms}
        </Button>
      )}
    </div>
  );
}

function Room({ id }: { id: string }) {
  const { c } = useDatingCopy();
  const online = useOnline();
  const [connected, setConnected] = useState(false);
  const [reporting, setReporting] = useState(false);
  const query = useQuery({
    queryKey: ['dating', 'rooms', id],
    queryFn: () => dating.room(id),
    refetchInterval: 2000,
  });
  const action = useDatingAction((input: Parameters<typeof dating.roomAction>[1]) =>
    dating.roomAction(id, input),
  );
  const report = useDatingAction(
    () => dating.reportRoom(id, 'unsafe'),
    () => setReporting(false),
  );
  const room = query.data;
  const staff = ['HOST', 'CO_HOST', 'MODERATOR'].includes(room?.role ?? '');
  const busy = !online || action.isPending || report.isPending;
  return (
    <DatingRead query={query}>
      {room && (
        <Card>
          <div className="dating-stack">
            <h2>
              <bdi>{room.title}</bdi>
            </h2>
            <p className="dating-detail" dir="auto">
              {room.description}
            </p>
            {room.endedAt ? (
              <p role="status">{c.roomsEmpty}</p>
            ) : (
              <>
                {!connected && (
                  <Button disabled={busy} onClick={() => setConnected(true)}>
                    {c.joinRoom}
                  </Button>
                )}
                {connected && (
                  <MediaPanel
                    id={id}
                    scope="dating"
                    people={room.members}
                    microphone={room.joined && room.role !== 'LISTENER'}
                    video={false}
                  />
                )}
                <div className="dating-actions">
                  {connected && (
                    <Button
                      className="dating-secondary"
                      onClick={() => {
                        setConnected(false);
                        if (room.joined) action.mutate({ op: 'leave' });
                      }}
                    >
                      {c.leaveRoom}
                    </Button>
                  )}
                  {room.joined && room.role === 'LISTENER' && (
                    <Button
                      className="dating-secondary"
                      disabled={busy}
                      onClick={() => action.mutate({ op: 'requestSpeaker' })}
                    >
                      {c.speaker}
                    </Button>
                  )}
                  {room.role === 'HOST' && (
                    <Button
                      className="dating-secondary"
                      disabled={busy}
                      onClick={() =>
                        action.mutate({ op: 'end' }, { onSuccess: () => setConnected(false) })
                      }
                    >
                      {c.endRoom}
                    </Button>
                  )}
                  {room.joined && (
                    <Button
                      className="dating-secondary"
                      disabled={busy}
                      onClick={() => setReporting(!reporting)}
                    >
                      {reporting ? c.cancel : c.report}
                    </Button>
                  )}
                  {reporting && (
                    <Button disabled={busy} onClick={() => report.mutate()}>
                      {c.report}
                    </Button>
                  )}
                </div>
                {staff && (
                  <ul className="dating-stack">
                    {room.requests.map((person) => (
                      <li className="dating-actions" key={person.id}>
                        <bdi>{person.displayName}</bdi>
                        <Button
                          className="dating-secondary"
                          disabled={busy}
                          onClick={() => action.mutate({ op: 'approve', userId: person.id })}
                        >
                          {c.approve}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                {staff && (
                  <ul className="dating-stack">
                    {room.members
                      .filter((person) => person.role !== 'HOST')
                      .map((person) => (
                        <li className="dating-actions" key={person.id}>
                          <bdi>{person.displayName}</bdi>
                          <Button
                            className="dating-secondary"
                            disabled={busy}
                            onClick={() => action.mutate({ op: 'mute', userId: person.id })}
                          >
                            {c.mute}
                          </Button>
                          <Button
                            className="dating-secondary"
                            disabled={busy}
                            onClick={() => action.mutate({ op: 'remove', userId: person.id })}
                          >
                            {c.remove}
                          </Button>
                          <Button
                            className="dating-secondary"
                            disabled={busy}
                            onClick={() => action.mutate({ op: 'ban', userId: person.id })}
                          >
                            {c.ban}
                          </Button>
                        </li>
                      ))}
                  </ul>
                )}
              </>
            )}
            <DatingFeedback
              pending={action.isPending || report.isPending}
              error={action.error ?? report.error}
              saved={action.isSuccess || report.isSuccess}
            />
          </div>
        </Card>
      )}
    </DatingRead>
  );
}

export function DatingRooms({ id }: { id?: string }) {
  const { t } = useDatingCopy();
  const { voice_rooms } = useLiveFeatures();
  if (!voice_rooms)
    return (
      <Card>
        <p role="alert">{t('denied')}</p>
      </Card>
    );
  return id ? <Room id={id} /> : <RoomDirectory />;
}
