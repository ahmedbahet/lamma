'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { chats } from '@lamma/api-client';
import { chatSearchQuery } from '@lamma/validation';
import { Button, EmptyState, Input, Skeleton } from '@lamma/ui';
import { ChatFeedback, useChatCopy } from './common';

export function HistorySearch({ id, disabled }: { id: string; disabled: boolean }) {
  const c = useChatCopy();
  const [query, setQuery] = useState('');
  const [invalid, setInvalid] = useState(false);
  const search = useMutation({
    mutationFn: (input: { query: string; before?: number }) => chats.searchHistory(id, input),
  });
  return (
    <details className="chat-layout">
      <summary>{c.searchHistory}</summary>
      <form
        className="chat-row"
        onSubmit={(event) => {
          event.preventDefault();
          const input = chatSearchQuery.safeParse({ query });
          setInvalid(!input.success);
          if (input.success && !disabled) search.mutate(input.data);
        }}
      >
        <Input
          aria-label={c.searchHistory}
          type="search"
          dir="auto"
          required
          maxLength={100}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setInvalid(false);
            search.reset();
          }}
        />
        <Button type="submit" disabled={disabled || search.isPending}>
          {c.searchHistory}
        </Button>
      </form>
      {search.isPending && <Skeleton label={c.loading} />}
      <ChatFeedback
        failure={search.error}
        invalid={invalid}
        retry={() => {
          if (!disabled && search.variables) search.mutate(search.variables);
        }}
      />
      {search.data && (
        <>
          {search.data.items.length ? (
            <ul className="chat-layout">
              {search.data.items.map(({ id: messageId, text }) => (
                <li key={messageId} dir="auto">
                  {text}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>{c.noHistoryMatches}</EmptyState>
          )}
          {search.data.nextBefore !== null && (
            <Button
              disabled={disabled}
              onClick={() =>
                search.mutate({
                  query,
                  before: search.data?.nextBefore ?? undefined,
                })
              }
            >
              {c.more}
            </Button>
          )}
        </>
      )}
    </details>
  );
}
