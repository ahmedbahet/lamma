'use client';

import { useContext, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { chats, social } from '@lamma/api-client';
import { Button, Card, EmptyState, Input } from '@lamma/ui';
import { createGroupChat, messageRequestText, type OpenDirectChat } from '@lamma/validation';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { LocaleContext } from '../shell';
import {
  Avatar,
  ChatFeedback,
  ChatState,
  FriendsPicker,
  clientId,
  useChatCopy,
  useOnline,
} from './common';

export function NewChat() {
  const c = useChatCopy(),
    online = useOnline(),
    router = useRouter();
  const locale = useContext(LocaleContext);
  const [term, setTerm] = useState('');
  const [target, setTarget] = useState<{ id: string; label: string }>();
  const search = useForm<{ term: string }>();
  const results = useQuery({
    queryKey: ['people', 'chat', locale, term],
    queryFn: () => social.search({ q: term, category: 'users', locale, limit: 20 }),
    enabled: term.length >= 2,
    retry: false,
  });
  const open = useMutation({
    mutationFn: chats.open,
    onSuccess: ({ id }, input) =>
      router.push('/chats/' + id + (input.initial ? '?requested=1' : '')),
  });
  return (
    <section className="chat-layout">
      <Link className="chat-back" href="/chats">
        {c.back}
      </Link>
      <h1>{c.newChat}</h1>
      <form className="chat-row" onSubmit={search.handleSubmit(({ term }) => setTerm(term.trim()))}>
        <Input
          aria-label={c.username}
          placeholder={c.username}
          required
          minLength={2}
          maxLength={100}
          {...search.register('term')}
        />
        <Button disabled={!online} type="submit">
          {c.findPeople}
        </Button>
      </form>
      {term.length >= 2 && (
        <ChatState
          waiting={results.isPending}
          failure={results.error}
          retry={() => void results.refetch()}
        >
          {results.data?.users.items.length ? (
            <ul className="chat-inbox">
              {results.data.users.items.map((person) => (
                <li key={person.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setTarget(person);
                      open.reset();
                    }}
                    aria-pressed={target?.id === person.id}
                  >
                    <Avatar name={person.label} />
                    <strong dir="auto">{person.label}</strong>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>{c.emptySearch}</EmptyState>
          )}
        </ChatState>
      )}
      {target && (
        <RequestStart key={target.id} user={target} send={open.mutate} busy={open.isPending} />
      )}
      <FriendsPicker
        label={c.friends}
        render={(friend) => (
          <Button
            disabled={!online || open.isPending}
            onClick={() => open.mutate({ userId: friend.id })}
          >
            <bdi>{friend.name}</bdi>
          </Button>
        )}
      />
      <ChatFeedback
        failure={open.error}
        success={open.isSuccess}
        retry={() => {
          if (open.variables) open.mutate(open.variables);
        }}
      />
    </section>
  );
}

function RequestStart({
  user,
  send,
  busy,
}: {
  user: { id: string; label: string };
  send: (input: OpenDirectChat) => void;
  busy: boolean;
}) {
  const c = useChatCopy(),
    online = useOnline();
  const draft = useForm<{ text: string }>();
  const requestId = useRef<string | undefined>(undefined);
  return (
    <Card className="chat-layout">
      <strong dir="auto">{user.label}</strong>
      <form
        className="chat-layout"
        onSubmit={draft.handleSubmit(({ text }) => {
          const value = messageRequestText.safeParse(text);
          if (!value.success) return;
          send({
            userId: user.id,
            initial: { clientId: (requestId.current ??= clientId()), text: value.data },
          });
        })}
      >
        <label className="chat-field">
          {c.requestText}
          <textarea dir="auto" rows={3} maxLength={500} required {...draft.register('text')} />
        </label>
        <small>{c.requestHint}</small>
        <Button type="submit" disabled={busy || !online}>
          {c.sendRequest}
        </Button>
      </form>
    </Card>
  );
}

export function CreateChatGroup() {
  const c = useChatCopy(),
    online = useOnline(),
    router = useRouter();
  const [selected, select] = useState<string[]>([]);
  const [invalid, setInvalid] = useState(false);
  const creationKey = useRef<string | undefined>(undefined);
  const form = useForm<{ name: string }>();
  const create = useMutation({
    mutationFn: chats.create,
    onSuccess: ({ id }) => router.push('/chats/' + id),
  });
  return (
    <section className="chat-layout">
      <Link className="chat-back" href="/chats">
        {c.back}
      </Link>
      <h1>{c.createGroup}</h1>
      <form
        className="chat-layout"
        onSubmit={form.handleSubmit(({ name }) => {
          const result = createGroupChat.safeParse({
            name,
            memberIds: selected,
            clientId: (creationKey.current ??= clientId()),
          });
          setInvalid(!result.success);
          if (result.success) create.mutate(result.data);
        })}
      >
        <label className="chat-field">
          {c.groupName}
          <Input required maxLength={100} {...form.register('name')} />
        </label>
        <small>{c.groupHistory}</small>
        <FriendsPicker
          label={c.pickFriends}
          render={({ id, name }) => (
            <label className="chat-checkbox">
              <input
                type="checkbox"
                checked={selected.includes(id)}
                disabled={selected.length >= 99 && !selected.includes(id)}
                onChange={(event) => {
                  select(
                    event.target.checked
                      ? [...selected, id]
                      : selected.filter((value) => value !== id),
                  );
                  setInvalid(false);
                }}
              />
              <bdi>{name}</bdi>
            </label>
          )}
        />
        <Button type="submit" disabled={!online || create.isPending || !selected.length}>
          {c.createGroup}
        </Button>
      </form>
      <ChatFeedback
        failure={create.error}
        invalid={invalid}
        success={create.isSuccess}
        retry={() => {
          if (create.variables) create.mutate(create.variables);
        }}
      />
    </section>
  );
}
