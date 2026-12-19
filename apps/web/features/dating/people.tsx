'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useQuery } from '@tanstack/react-query';
import { dating, social } from '@lamma/api-client';
import { Button, Card } from '@lamma/ui';
import {
  datingPrompt,
  type DatingCrushInput,
  type DatingInteractionInput,
} from '@lamma/validation';
import { clientId, useOnline } from '../messaging/common';
import { DatingFeedback, DatingRead, datingRoute, useDatingAction, useDatingCopy } from './common';

type Person = Awaited<ReturnType<typeof dating.discover>>['items'][number];

export function PersonCard({ person }: { person: Person }) {
  const { c, labels, number, region, locale } = useDatingCopy();
  const percent = (value: number) =>
    new Intl.NumberFormat(locale, { style: 'percent' }).format(value / 100);
  return (
    <Card>
      <article className="dating-stack">
        {person.photos.length > 0 && (
          <div className="dating-photos">
            {person.photos.map((photo, index) => (
              <Image
                key={photo.split('?')[0]}
                unoptimized
                src={photo}
                width={288}
                height={208}
                alt={c.photoLabel + ' ' + number(index + 1)}
              />
            ))}
          </div>
        )}
        <div>
          <h2>
            <bdi>{person.displayName}</bdi> · {number(person.age)}
          </h2>
          <p className="dating-muted">
            {c.sample}
            {person.region && <> · {region(person.region)}</>}
          </p>
        </div>
        <dl className="dating-summary">
          <div>
            <dt>{c.shared}</dt>
            <dd>{number(person.sharedInterests)}</dd>
          </div>
          {person.answerSimilarity !== null && (
            <div>
              <dt>{c.similarity}</dt>
              <dd>{percent(person.answerSimilarity)}</dd>
            </div>
          )}
          <div>
            <dt>{c.confidence}</dt>
            <dd>{percent(person.confidence)}</dd>
          </div>
        </dl>
        {person.biography && (
          <p className="dating-detail" dir="auto">
            {person.biography}
          </p>
        )}
        {person.interests.length > 0 && (
          <ul className="dating-actions">
            {person.interests.map((interest) => (
              <li key={interest}>
                <bdi>{interest}</bdi>
              </li>
            ))}
          </ul>
        )}
        {datingPrompt.options.map((key) => {
          const answer = person.prompts.find((prompt) => prompt.key === key)?.answer;
          return answer ? (
            <div key={key}>
              <h3>{labels.prompt[key]}</h3>
              <p className="dating-detail" dir="auto">
                {answer}
              </p>
            </div>
          ) : null;
        })}
      </article>
    </Card>
  );
}

function DiscoveryActions({ person }: { person: Person }) {
  const { c, number } = useDatingCopy();
  const online = useOnline();
  const [slot, setSlot] = useState(1);
  const slots = useQuery({ queryKey: ['dating', 'crushes'], queryFn: dating.crushes });
  const move = useDatingAction((input: DatingInteractionInput) => dating.interact(input));
  const crush = useDatingAction((input: DatingCrushInput) => dating.crush(input));
  const block = useDatingAction(social.block);
  return (
    <div className="dating-stack">
      <div className="dating-actions">
        <Button
          className="dating-secondary"
          disabled={!online || move.isPending}
          onClick={() =>
            move.mutate({ targetId: person.id, action: 'PASS', requestId: clientId() })
          }
        >
          {c.pass}
        </Button>
        <Link className="dating-link" href={datingRoute('blind-date')}>
          {c.play}
        </Link>
        <Button
          disabled={!online || move.isPending}
          onClick={() =>
            move.mutate({ targetId: person.id, action: 'LIKE', requestId: clientId() })
          }
        >
          {c.like}
        </Button>
        <Button
          className="dating-secondary"
          disabled={!online || block.isPending}
          onClick={() => block.mutate(person.id)}
        >
          {c.block}
        </Button>
      </div>
      <div className="dating-actions">
        <label>
          {c.slot}
          <select value={slot} onChange={(e) => setSlot(Number(e.target.value))}>
            {[1, 2, 3, 4, 5].map((position) => (
              <option value={position} key={position}>
                {number(position)} ·{' '}
                {slots.data?.occupied.includes(position) ? c.slotUsed : c.slotFree}
              </option>
            ))}
          </select>
        </label>
        <Button
          className="dating-secondary"
          disabled={!online || crush.isPending || !slots.data}
          onClick={() =>
            crush.mutate({ action: 'SET', slot, targetId: person.id, requestId: clientId() })
          }
        >
          {c.addCrush}
        </Button>
      </div>
      <DatingFeedback
        pending={move.isPending || crush.isPending || block.isPending}
        error={move.error ?? crush.error ?? block.error ?? slots.error}
        saved={crush.isSuccess}
        retry={() =>
          move.error && move.variables
            ? move.mutate(move.variables)
            : crush.error && crush.variables
              ? crush.mutate(crush.variables)
              : block.error
                ? block.mutate(person.id)
                : void slots.refetch()
        }
      />
    </div>
  );
}

export function Discovery() {
  const { c } = useDatingCopy();
  const preferences = useQuery({
    queryKey: ['dating', 'preferences'],
    queryFn: dating.preferences,
  });
  const results = useQuery({
    queryKey: ['dating', 'discover'],
    queryFn: dating.discover,
    enabled: !!preferences.data?.discoverable,
    refetchInterval: 90_000,
  });
  const person = results.data?.items[0];
  return (
    <DatingRead query={preferences}>
      {!preferences.data?.discoverable ? (
        <Card>
          <p>{c.prepare}</p>
          <div className="dating-actions">
            <Link className="dating-link" href={datingRoute('profile')}>
              {c.profile}
            </Link>
            <Link className="dating-link" href={datingRoute('preferences')}>
              {c.preferences}
            </Link>
          </div>
        </Card>
      ) : (
        <DatingRead query={results} empty={results.data && !person ? c.empty : undefined}>
          {person && (
            <div className="dating-stack">
              <PersonCard person={person} />
              <DiscoveryActions person={person} />
            </div>
          )}
        </DatingRead>
      )}
    </DatingRead>
  );
}

export function Crushes() {
  const { c, number } = useDatingCopy();
  const online = useOnline();
  const query = useQuery({ queryKey: ['dating', 'crushes'], queryFn: dating.crushes });
  const action = useDatingAction(dating.crush);
  return (
    <DatingRead query={query}>
      <Card>
        <div className="dating-stack">
          <p>{c.crushHelp}</p>
          <ul className="dating-stack">
            {[1, 2, 3, 4, 5].map((slot) => {
              const occupied = query.data?.occupied.includes(slot);
              return (
                <li key={slot} className="dating-actions">
                  <span>
                    {c.slot} {number(slot)} · {occupied ? c.slotUsed : c.slotFree}
                  </span>
                  {occupied && (
                    <Button
                      className="dating-secondary"
                      disabled={!online || action.isPending}
                      onClick={() =>
                        action.mutate({ action: 'REMOVE', slot, requestId: clientId() })
                      }
                    >
                      {c.clearSlot}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          <Link className="dating-link" href={datingRoute('discover')}>
            {c.chooseCrush}
          </Link>
          <DatingFeedback
            pending={action.isPending}
            error={action.error}
            saved={action.isSuccess}
            retry={() => action.variables && action.mutate(action.variables)}
          />
        </div>
      </Card>
    </DatingRead>
  );
}

export function Matches({ kind }: { kind: 'matches' | 'likes' }) {
  const { c } = useDatingCopy();
  const online = useOnline();
  const [cursor, setCursor] = useState<string>();
  const [confirm, setConfirm] = useState<string>();
  const query = useQuery({
    queryKey: ['dating', kind, cursor],
    queryFn: () => dating.matches(kind, cursor),
    refetchInterval: 5000,
  });
  const unmatch = useDatingAction(dating.unmatch, () => setConfirm(undefined));
  const read = useDatingAction(dating.readMatch);
  return (
    <div className="dating-stack">
      <DatingRead
        query={query}
        empty={
          query.data?.items.length === 0 ? (kind === 'likes' ? c.mutualLikes : c.empty) : undefined
        }
      >
        <ul className="dating-stack">
          {query.data?.items.map((match) => (
            <li key={match.id}>
              <Card>
                <div className="dating-stack">
                  <h2>
                    <bdi>{match.partner.displayName}</bdi>
                  </h2>
                  {match.unread && <p role="status">{c.newMatch}</p>}
                  <div className="dating-actions">
                    <Link className="dating-link" href={datingRoute('matches/' + match.id)}>
                      {c.chat}
                    </Link>
                    {match.unread && (
                      <Button
                        className="dating-secondary"
                        disabled={!online || read.isPending}
                        onClick={() => read.mutate(match.id)}
                      >
                        {c.markRead}
                      </Button>
                    )}
                    {confirm !== match.id && (
                      <Button
                        className="dating-secondary"
                        disabled={!online || unmatch.isPending}
                        onClick={() => setConfirm(match.id)}
                      >
                        {c.unmatch}
                      </Button>
                    )}
                  </div>
                  {confirm === match.id && (
                    <div className="dating-actions">
                      <p>{c.confirmUnmatch}</p>
                      <Button
                        disabled={!online || unmatch.isPending}
                        onClick={() => unmatch.mutate(match.id)}
                      >
                        {c.unmatch}
                      </Button>
                      <Button className="dating-secondary" onClick={() => setConfirm(undefined)}>
                        {c.cancel}
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </DatingRead>
      <div className="dating-actions">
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
            {c[kind]}
          </Button>
        )}
      </div>
      <DatingFeedback
        pending={unmatch.isPending || read.isPending}
        error={unmatch.error ?? read.error}
        saved={unmatch.isSuccess || read.isSuccess}
      />
    </div>
  );
}
