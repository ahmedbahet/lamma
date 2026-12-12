'use client';

import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { chats } from '@lamma/api-client';
import { chatTab } from '@lamma/validation';
import { Button, EmptyState } from '@lamma/ui';
import Link from 'next/link';
import { Archive, MessageCirclePlus, UsersRound } from 'lucide-react';
import { Avatar, ChatState, useChatCopy, useChatUpdates } from './common';

type Tab = (typeof chatTab.options)[number];

export function ChatInbox({ initial = 'all' }: { initial?: Tab }) {
  const [tab, setTab] = useState<Tab>(initial);
  const [archived, archive] = useState(false);
  const c = useChatCopy();
  useChatUpdates();
  const query = useInfiniteQuery({
    queryKey: ['chats', 'inbox', tab, archived],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      chats.list({ tab, archived: archived ? 'true' : 'false', cursor: pageParam }),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    refetchInterval: 20000,
    retry: false,
  });
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <section className="chat-layout">
      <header className="chat-header">
        <h1>{c.chats}</h1>
        <div className="chat-row">
          <Link className="button chat-icon" href="/groups/create" aria-label={c.createGroup}>
            <UsersRound size={20} />
          </Link>
          <Link className="button chat-icon" href="/chats/new" aria-label={c.newChat}>
            <MessageCirclePlus size={20} />
          </Link>
        </div>
      </header>
      <div className="chat-row chat-tabs" role="group" aria-label={c.chats}>
        {chatTab.options.map((value) => (
          <Button key={value} aria-pressed={tab === value} onClick={() => setTab(value)}>
            {c[value]}
          </Button>
        ))}
        <Button
          className="chat-icon"
          aria-label={c.archived}
          aria-pressed={archived}
          onClick={() => archive(!archived)}
        >
          <Archive size={19} />
        </Button>
      </div>
      <ChatState waiting={query.isPending} failure={query.error} retry={() => void query.refetch()}>
        {items.length ? (
          <ul className="chat-inbox">
            {items.map((chat) => (
              <li key={chat.id}>
                <Link href={'/chats/' + chat.id}>
                  <Avatar name={chat.title} assetId={chat.avatarId} />
                  <span>
                    <strong dir="auto">{chat.title || c.genericPerson}</strong>
                    {chat.request && (
                      <small>{chat.request.incoming ? c.incoming : c.pending}</small>
                    )}
                    {chat.peer?.username && !chat.request && (
                      <small>
                        <bdi>@{chat.peer.username}</bdi>
                      </small>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState>{c.emptyChats}</EmptyState>
        )}
        {query.hasNextPage && (
          <Button disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
            {c.more}
          </Button>
        )}
      </ChatState>
    </section>
  );
}
