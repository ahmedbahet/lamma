'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { chats } from '@lamma/api-client';
import { Button, EmptyState } from '@lamma/ui';
import { ChatState, useChatCopy } from './common';

export function ChatPicker({
  disabled,
  pick,
  exclude,
}: {
  disabled: boolean;
  pick: (chatId: string) => void;
  exclude?: string;
}) {
  const c = useChatCopy();
  const conversations = useInfiniteQuery({
    queryKey: ['chats', 'picker'],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => chats.list({ cursor: pageParam }),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
  });
  const list = conversations.data?.pages
    .flatMap((page) => page.items)
    .filter((chat) => chat.id !== exclude && !chat.request);
  return (
    <ChatState
      waiting={conversations.isPending}
      failure={conversations.error}
      retry={() => void conversations.refetch()}
    >
      <div className="chat-layout" role="group" aria-label={c.chooseChat}>
        {!list?.length && <EmptyState>{c.emptyChats}</EmptyState>}
        {list?.map((chat) => (
          <Button key={chat.id} disabled={disabled} onClick={() => pick(chat.id)}>
            <bdi>{chat.title || c.genericPerson}</bdi>
          </Button>
        ))}
        {conversations.hasNextPage && (
          <Button
            disabled={disabled || conversations.isFetchingNextPage}
            onClick={() => void conversations.fetchNextPage()}
          >
            {c.more}
          </Button>
        )}
      </div>
    </ChatState>
  );
}
