'use client';

import { useContext, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { chats } from '@lamma/api-client';
import { chatTyping, chatTypingIntent, events, presenceChanged } from '@lamma/event-contracts';
import { Button, EmptyState, Toast } from '@lamma/ui';
import { chatText, type MessageSend, type MessageView } from '@lamma/validation';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { LocaleContext } from '../shell';
import { CallLauncher } from '../live/calls';
import { useGameSocket, useSocketEvent } from '../realtime/provider';
import {
  Avatar,
  ChatFeedback,
  ChatState,
  chatDenied,
  clientId,
  useChatCopy,
  useChatUpdates,
  useOnline,
} from './common';
import { MessageTile } from './message-tile';
import { GiftPicker } from './gift-picker';
import { ChatSettings, type Detail } from './settings';
import { refreshTimeline } from './timeline';
import { uploadImage } from '../profile/upload-image';
import { RecordVoice } from './record-voice';
import { HistorySearch } from './history-search';
import { ChatPicker } from './chat-picker';

type Page = Awaited<ReturnType<typeof chats.messages>>;
const noMessages: MessageView[] = [];

export function ChatThread({ id, requested }: { id: string; requested: boolean }) {
  const c = useChatCopy();
  const online = useOnline();
  const refresh = useChatUpdates();
  const query = useQuery({
    queryKey: ['chats', 'detail', id],
    queryFn: () => chats.detail(id),
    refetchInterval: 12000,
    retry: false,
  });
  return (
    <section className="chat-layout">
      <Link className="chat-back" href="/chats">
        {c.back}
      </Link>
      <ChatState
        waiting={query.isPending}
        failure={online || !query.data || chatDenied(query.error) ? query.error : null}
        retry={() => void query.refetch()}
      >
        {query.data && (
          <Conversation key={id} chat={query.data} refresh={refresh} requested={requested} />
        )}
      </ChatState>
    </section>
  );
}

function Conversation({
  chat,
  refresh,
  requested,
}: {
  chat: Detail;
  refresh: () => void;
  requested: boolean;
}) {
  const c = useChatCopy(),
    online = useOnline(),
    locale = useContext(LocaleContext);
  const router = useRouter(),
    client = useQueryClient(),
    socket = useGameSocket();
  const { id } = chat;
  const key = ['chats', 'timeline', id] as const;
  const [presence, setPresence] = useState(false);
  const [typingUntil, setTyping] = useState(0);
  const lastTyping = useRef(0);
  useSocketEvent(events.presenceChanged, (event) => {
    if (event.aggregateId === chat.peer?.id)
      setPresence(presenceChanged.parse(event).payload.online);
  });
  useSocketEvent(events.chatTyping, (event) => {
    if (event.aggregateId === id) setTyping(+new Date(chatTyping.parse(event).payload.expiresAt));
  });
  useEffect(() => {
    if (!typingUntil) return;
    const timer = setTimeout(() => setTyping(0), Math.max(0, typingUntil - Date.now()));
    return () => clearTimeout(timer);
  }, [typingUntil]);

  const timeline = useQuery({
    queryKey: key,
    queryFn: () =>
      refreshTimeline((query) => chats.messages(id, query), client.getQueryData<Page>(key)),
    refetchInterval: 15000,
    retry: false,
  });
  const earlier = useMutation({
    mutationFn: (before: number) => chats.messages(id, { before }),
    onSuccess: (page) =>
      client.setQueryData<Page>(
        key,
        (current) =>
          current && {
            ...current,
            earlierCursor: page.earlierCursor,
            items: [
              ...page.items.filter((item) => !current.items.some((row) => row.id === item.id)),
              ...current.items,
            ],
          },
      ),
  });
  const action = useMutation({
    mutationFn: (task: () => Promise<unknown>) => task(),
    onSuccess: refresh,
  });
  const send = useMutation({
    mutationFn: (value: MessageSend) => chats.send(id, value),
    onSuccess: refresh,
  });
  const items = timeline.data?.items ?? noMessages;
  const pending =
    send.variables && !items.some((message) => message.clientId === send.variables?.clientId)
      ? send.variables
      : null;
  const locked = !!chat.request;
  const compose = useForm<{ text: string }>();
  const [reply, setReply] = useState<MessageView>();
  const [editing, setEditing] = useState<MessageView>();
  const [forwarding, setForwarding] = useState<string>();
  const [invalid, setInvalid] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const last = items.at(-1)?.id;
  const pendingId = pending?.clientId;
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [last, pendingId]);
  useReceipts(chat, items, online && !locked && !timeline.error);

  const clock = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' });
  const disabled = !online || action.isPending;
  const field = compose.register('text');
  function uploadAttachment(file: Blob, kind: 'photo' | 'video' | 'voice') {
    const client = clientId();
    let attachmentId: string | undefined;
    action.mutate(async () => {
      attachmentId ??= await uploadImage(file, {
        chatId: id,
        video: kind === 'video' ? true : undefined,
        voice: kind === 'voice' ? true : undefined,
      });
      await chats.send(id, { clientId: client, attachmentId, replyToId: reply?.id });
      setReply(undefined);
    });
  }
  return (
    <>
      <header className="chat-header">
        <div className="chat-heading">
          <Avatar name={chat.title} assetId={chat.avatarId} username={chat.peer?.username} />
          <div>
            <h1 dir="auto">{chat.title || c.genericPerson}</h1>
            {presence && <small>{c.online}</small>}
          </div>
        </div>
      </header>
      {!locked && (
        <CallLauncher
          people={chat.peer ? [chat.peer] : chat.members.filter(({ id }) => id !== chat.viewerId)}
        />
      )}
      {!locked && <ChatSettings chat={chat} run={action.mutate} disabled={disabled} />}
      {!locked && <HistorySearch id={id} disabled={disabled} />}
      {!locked && forwarding && (
        <div className="chat-layout">
          <ChatPicker
            exclude={id}
            disabled={disabled}
            pick={(destinationId) => {
              const key = clientId();
              action.mutate(async () => {
                await chats.forward(id, forwarding, { destinationId, clientId: key });
                setForwarding(undefined);
              });
            }}
          />
          <Button disabled={action.isPending} onClick={() => setForwarding(undefined)}>
            {c.cancel}
          </Button>
        </div>
      )}
      {chat.request && (
        <div className="chat-layout chat-request">
          <strong>{chat.request.incoming ? c.incoming : c.pending}</strong>
          {requested && !chat.request.incoming && <Toast>{c.sentRequest}</Toast>}
          {chat.request.incoming && (
            <div className="chat-row">
              {(['accept', 'decline', 'block', 'report'] as const).map((decision) => (
                <Button
                  key={decision}
                  disabled={disabled}
                  onClick={() =>
                    action.mutate(async () => {
                      await chats.request(id, { action: decision });
                      if (decision !== 'accept') router.replace('/chats/requests');
                    })
                  }
                >
                  {c[decision]}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
      <ChatState
        waiting={timeline.isPending}
        failure={online || !timeline.data || chatDenied(timeline.error) ? timeline.error : null}
        retry={() => void timeline.refetch()}
      >
        <div className="chat-scroll" ref={scroller}>
          {timeline.data?.earlierCursor && (
            <Button
              disabled={!online || earlier.isPending || timeline.isFetching}
              onClick={() => {
                if (timeline.data?.earlierCursor) earlier.mutate(timeline.data.earlierCursor);
              }}
            >
              {c.earlier}
            </Button>
          )}
          <ChatFeedback
            failure={earlier.error}
            retry={() => {
              if (earlier.variables) earlier.mutate(earlier.variables);
            }}
          />
          {!items.length && !pending && <EmptyState>{c.emptyMessages}</EmptyState>}
          <ol
            className="chat-timeline"
            aria-label={c.chats}
            role="log"
            aria-relevant="additions text"
          >
            {items.map((item) => (
              <MessageTile
                chatId={id}
                key={item.id}
                item={item}
                own={item.senderId === chat.viewerId}
                canPin={chat.kind === 'DIRECT' || chat.role === 'OWNER' || chat.role === 'ADMIN'}
                locked={locked}
                disabled={disabled}
                clock={clock}
                reply={() => {
                  setReply(item);
                  setEditing(undefined);
                  compose.setFocus('text');
                }}
                edit={() => {
                  setEditing(item);
                  setReply(undefined);
                  compose.setValue('text', item.text ?? '');
                  compose.setFocus('text');
                }}
                change={(input) => action.mutate(() => chats.change(id, item.id, input))}
                forward={() => setForwarding(item.id)}
                join={() =>
                  action.mutate(async () => {
                    const { roomId } = await chats.joinInvitation(id, item.id);
                    router.push('/game-room/' + roomId);
                  })
                }
              />
            ))}
            {pending && (
              <li className="chat-message chat-mine">
                <p dir="auto">{pending.text}</p>
                <small>{send.isError ? c.failed : send.isSuccess ? c.sent : c.sending}</small>
                {send.isError && (
                  <div className="chat-row">
                    <Button disabled={!online} onClick={() => send.mutate(pending)}>
                      {c.retry}
                    </Button>
                    <Button
                      onClick={() => {
                        compose.setValue('text', pending.text ?? '');
                        send.reset();
                      }}
                    >
                      {c.cancel}
                    </Button>
                  </div>
                )}
              </li>
            )}
          </ol>
        </div>
      </ChatState>
      {!!typingUntil && !locked && <small role="status">{c.typing}</small>}
      {!locked && chat.kind === 'DIRECT' && (
        <GiftPicker chatId={id} disabled={disabled} onSent={refresh} />
      )}
      {!locked && (
        <RecordVoice
          disabled={disabled || send.isPending || send.isError || timeline.isError}
          send={(audio) => uploadAttachment(audio, 'voice')}
        />
      )}
      {!locked && (
        <label className="chat-layout">
          {c.attachMedia}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,video/mp4,video/quicktime,video/webm"
            disabled={disabled || send.isPending || send.isError || timeline.isError}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) uploadAttachment(file, file.type.startsWith('video/') ? 'video' : 'photo');
            }}
          />
        </label>
      )}
      {!locked && (
        <form
          className="chat-layout"
          onSubmit={compose.handleSubmit(({ text }) => {
            const parsed = chatText.safeParse(text);
            setInvalid(!parsed.success);
            if (!parsed.success || !online) return;
            if (editing) {
              const messageId = editing.id;
              action.mutate(() =>
                chats.change(id, messageId, { action: 'edit', text: parsed.data }),
              );
            } else {
              send.mutate({ clientId: clientId(), text: parsed.data, replyToId: reply?.id });
            }
            setReply(undefined);
            setEditing(undefined);
            compose.reset();
          })}
        >
          {(reply || editing) && (
            <div className="chat-quote">
              <span>
                {editing ? c.edit : c.replying} <bdi>{(editing ?? reply)?.text}</bdi>
              </span>
              <Button
                onClick={() => {
                  setReply(undefined);
                  setEditing(undefined);
                  compose.reset();
                }}
              >
                {c.cancel}
              </Button>
            </div>
          )}
          <div className="chat-row chat-composer">
            <textarea
              aria-label={c.message}
              placeholder={c.message}
              dir="auto"
              rows={2}
              maxLength={4000}
              required
              {...field}
              onChange={(event) => {
                void field.onChange(event);
                setInvalid(false);
                if (
                  event.target.value.trim() &&
                  socket?.connected &&
                  Date.now() - lastTyping.current > 1800
                ) {
                  lastTyping.current = Date.now();
                  socket.volatile.emit(
                    events.chatTyping,
                    chatTypingIntent.parse({ conversationId: id }),
                  );
                }
              }}
            />
            <Button
              type="submit"
              disabled={disabled || send.isPending || send.isError || timeline.isError}
            >
              {editing ? c.edit : c.send}
            </Button>
          </div>
        </form>
      )}
      <ChatFeedback
        failure={action.error}
        invalid={invalid}
        success={action.isSuccess}
        retry={() => {
          if (action.variables) action.mutate(action.variables);
        }}
      />
    </>
  );
}

function useReceipts(chat: Detail, items: MessageView[], enabled: boolean) {
  const delivered = useRef(new Set<string>());
  const read = useRef('');
  const running = useRef(false);
  const { id, viewerId, shareReads } = chat;
  useEffect(() => {
    if (!enabled || running.current || document.visibilityState !== 'visible') return;
    const through = items.at(-1)?.sequence;
    const readKey = through + ':' + shareReads;
    if (!through) return;
    const fresh = items.filter(
      (item) => item.senderId !== viewerId && !delivered.current.has(item.id),
    );
    if (!fresh.length && readKey === read.current) return;
    running.current = true;
    void (async () => {
      for (let index = 0; index < Math.max(fresh.length, 1); index += 50) {
        const messageIds = fresh.slice(index, index + 50).map((item) => item.id);
        await chats.acknowledge(id, { messageIds, through: index === 0 ? through : undefined });
        messageIds.forEach((messageId) => delivered.current.add(messageId));
        read.current = readKey;
      }
    })()
      .catch(() => {})
      .finally(() => {
        running.current = false;
      });
  }, [enabled, id, items, shareReads, viewerId]);
}
