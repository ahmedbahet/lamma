'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { chats } from '@lamma/api-client';
import { Button } from '@lamma/ui';
import { ChatFeedback, clientId, useChatCopy, useOnline } from './common';
import { ChatPicker } from './chat-picker';

export function GameInviteInChat({ roomId }: { roomId: string }) {
  const c = useChatCopy();
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const send = useMutation({
    mutationFn: ({ chatId, key }: { chatId: string; key: string }) =>
      chats.send(chatId, { clientId: key, inviteRoomId: roomId }),
    onSuccess: () => setOpen(false),
  });
  return (
    <>
      <Button disabled={!online || send.isPending} onClick={() => setOpen(!open)}>
        {c.inviteChat}
      </Button>
      {open && (
        <ChatPicker
          disabled={!online || send.isPending}
          pick={(chatId) => send.mutate({ chatId, key: clientId() })}
        />
      )}
      <ChatFeedback
        failure={send.error}
        success={send.isSuccess}
        retry={() => {
          if (online && send.variables) send.mutate(send.variables);
        }}
      />
    </>
  );
}
