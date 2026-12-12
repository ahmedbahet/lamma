'use client';

import { useState } from 'react';
import { chats } from '@lamma/api-client';
import { Button, Input } from '@lamma/ui';
import { groupName, type GroupChatIntent } from '@lamma/validation';
import { FriendsPicker, useChatCopy } from './common';
import { uploadImage } from '../profile/upload-image';

export type Detail = Awaited<ReturnType<typeof chats.detail>>;
export type Task = (fn: () => Promise<unknown>) => void;

export function ChatSettings({
  chat,
  run,
  disabled,
}: {
  chat: Detail;
  run: Task;
  disabled: boolean;
}) {
  const c = useChatCopy();
  const [groupOpen, setGroupOpen] = useState(false);
  const [name, setName] = useState(chat.title);
  const canManage = chat.role === 'OWNER' || chat.role === 'ADMIN';
  const group = (input: GroupChatIntent) => run(() => chats.group(chat.id, input));
  return (
    <details className="chat-settings" onToggle={(event) => setGroupOpen(event.currentTarget.open)}>
      <summary>{c.conversationSettings}</summary>
      <div className="chat-layout">
        <div className="chat-row">
          <Button
            disabled={disabled}
            onClick={() =>
              run(() =>
                chats.preferences(chat.id, {
                  mute: chat.muted ? 'off' : 'forever',
                }),
              )
            }
          >
            {chat.muted ? c.unmute : c.mute}
          </Button>
          {!chat.muted && (
            <Button
              disabled={disabled}
              onClick={() =>
                run(() =>
                  chats.preferences(chat.id, {
                    mute: new Date(Date.now() + 3600000).toISOString(),
                  }),
                )
              }
            >
              {c.muteHour}
            </Button>
          )}
          <Button
            disabled={disabled}
            onClick={() =>
              run(() =>
                chats.preferences(chat.id, {
                  archived: !chat.archived,
                }),
              )
            }
          >
            {chat.archived ? c.unarchive : c.archive}
          </Button>
        </div>
        <label className="chat-checkbox">
          <input
            type="checkbox"
            checked={chat.shareReads}
            disabled={disabled}
            onChange={(event) => {
              const value = event.target.checked;
              run(() => chats.preferences(chat.id, { shareReads: value }));
            }}
          />
          {c.shareReads}
        </label>
        {chat.kind === 'GROUP' && (
          <>
            <small>{c.groupHistory}</small>
            <h2>{c.groupMembers}</h2>
            <ul className="chat-roster">
              {chat.members.map((member) => (
                <li key={member.id}>
                  <span>
                    <bdi>{member.name || c.genericPerson}</bdi> <small>{c[member.role]}</small>
                  </span>
                  {canManage && member.role !== 'OWNER' && member.id !== chat.viewerId && (
                    <div className="chat-row">
                      {(chat.role === 'OWNER' || member.role === 'MEMBER') && (
                        <Button
                          disabled={disabled}
                          onClick={() => group({ action: 'remove', userId: member.id })}
                        >
                          {c.remove}
                        </Button>
                      )}
                      {chat.role === 'OWNER' && (
                        <Button
                          disabled={disabled}
                          onClick={() =>
                            group({
                              action: 'role',
                              userId: member.id,
                              role: member.role === 'ADMIN' ? 'MEMBER' : 'ADMIN',
                            })
                          }
                        >
                          {member.role === 'ADMIN' ? c.demote : c.promote}
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {canManage && (
              <>
                <label className="chat-field">
                  {c.groupAvatar}
                  <Input
                    type="file"
                    accept="image/*"
                    disabled={disabled}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file)
                        run(async () =>
                          chats.group(chat.id, {
                            action: 'avatar',
                            assetId: await uploadImage(file),
                          }),
                        );
                      event.target.value = '';
                    }}
                  />
                </label>
                {chat.avatarId && (
                  <Button
                    disabled={disabled}
                    onClick={() => group({ action: 'avatar', assetId: null })}
                  >
                    {c.clearAvatar}
                  </Button>
                )}
                <div className="chat-row">
                  <Input
                    aria-label={c.groupName}
                    value={name}
                    maxLength={100}
                    onChange={(event) => setName(event.target.value)}
                  />
                  <Button
                    disabled={disabled || !groupName.safeParse(name).success}
                    onClick={() => group({ action: 'rename', name })}
                  >
                    {c.rename}
                  </Button>
                </div>
                {groupOpen && (
                  <FriendsPicker
                    label={c.pickFriends}
                    render={(person) =>
                      !chat.members.some((member) => member.id === person.id) && (
                        <Button
                          disabled={disabled}
                          onClick={() => group({ action: 'add', userId: person.id })}
                        >
                          {c.add} <bdi>{person.name}</bdi>
                        </Button>
                      )
                    }
                  />
                )}
              </>
            )}
            {chat.role !== 'OWNER' && (
              <Button disabled={disabled} onClick={() => group({ action: 'leave' })}>
                {c.leave}
              </Button>
            )}
          </>
        )}
      </div>
    </details>
  );
}
