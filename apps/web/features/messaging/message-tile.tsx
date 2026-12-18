'use client';

import { Gift, Pin } from 'lucide-react';
import { useContext } from 'react';
import { economyCopy } from '@lamma/localization';
import { LocaleContext } from '../shell';
import { Button } from '@lamma/ui';
import { chatEmoji, type MessageIntent, type MessageView } from '@lamma/validation';
import { useChatCopy } from './common';
import { Attachment } from './attachment';
import { ReportMessage } from './report-message';

export function MessageTile({
  item,
  chatId,
  own,
  canPin,
  locked,
  disabled,
  clock,
  reply,
  edit,
  change,
  join,
  forward,
}: {
  item: MessageView;
  chatId: string;
  own: boolean;
  canPin: boolean;
  locked: boolean;
  disabled: boolean;
  clock: Intl.DateTimeFormat;
  reply: () => void;
  edit: () => void;
  change: (action: MessageIntent) => void;
  join: () => void;
  forward: () => void;
}) {
  const c = useChatCopy();
  const economy = economyCopy[useContext(LocaleContext)];
  return (
    <li id={'message-' + item.id} className={'chat-message' + (own ? ' chat-mine' : '')}>
      <div className="chat-meta">
        {!own && <bdi>{item.senderName || c.genericPerson}</bdi>}
        <time dateTime={item.createdAt}>{clock.format(new Date(item.createdAt))}</time>
        {item.pinned && (
          <span aria-label={c.pinned}>
            <Pin size={14} aria-hidden="true" />
          </span>
        )}
      </div>
      {item.replyToId && (
        <a className="chat-reply" href={'#message-' + item.replyToId}>
          {c.reply}
        </a>
      )}
      {(item.deleted || item.text) && <p dir="auto">{item.deleted ? c.deleted : item.text}</p>}
      {item.forwarded && <small>{c.forwarded}</small>}
      {item.attachment && <Attachment attachment={item.attachment} disabled={disabled} />}
      {item.interactive === 'gameInvitation' && (
        <Button disabled={disabled || locked} onClick={join}>
          {c.gameInvitation}
        </Button>
      )}
      {item.interactive === 'virtualGift' && (
        <p className="chat-gift-label">
          <Gift size={18} aria-hidden="true" />
          {item.gift ? economy.products[item.gift.code].name : c.virtualGift}
        </p>
      )}
      {item.interactive === 'storyReply' && <p>{c.storyReply}</p>}
      <div className="chat-meta">
        {item.editedAt && !item.deleted && <small>{c.edited}</small>}
        {own && !!item.deliveredTo && <small>{item.readBy ? c.read : c.delivered}</small>}
      </div>
      {!!item.reactions.length && (
        <div className="chat-row">
          {item.reactions.map(({ emoji, count, mine }) => (
            <Button
              key={emoji}
              className="chat-icon"
              disabled={disabled || locked}
              aria-label={(mine ? c.removeReaction : c.react) + ' ' + emoji}
              aria-pressed={mine}
              onClick={() => change({ action: 'react', emoji: mine ? null : emoji })}
            >
              {emoji} <bdi>{count.toLocaleString(clock.resolvedOptions().locale)}</bdi>
            </Button>
          ))}
        </div>
      )}
      {!locked && (
        <details className="chat-actions">
          <summary>{c.options}</summary>
          <div className="chat-row">
            {!item.deleted && (
              <>
                <Button disabled={disabled} onClick={reply}>
                  {c.reply}
                </Button>
                {own &&
                  item.interactive !== 'virtualGift' &&
                  Date.now() - +new Date(item.createdAt) < 15 * 60000 && (
                    <Button disabled={disabled} onClick={edit}>
                      {c.edit}
                    </Button>
                  )}
                {own && item.text && !item.interactive && !item.attachment && (
                  <Button disabled={disabled} onClick={forward}>
                    {c.forward}
                  </Button>
                )}
                {canPin && (
                  <Button
                    disabled={disabled}
                    onClick={() => change({ action: 'pin', pinned: !item.pinned })}
                  >
                    {item.pinned ? c.unpin : c.pin}
                  </Button>
                )}
                {own && (
                  <Button
                    disabled={disabled}
                    onClick={() => {
                      if (window.confirm(c.confirmDelete)) change({ action: 'delete' });
                    }}
                  >
                    {c.removeMessage}
                  </Button>
                )}
              </>
            )}
            <Button disabled={disabled} onClick={() => change({ action: 'hide' })}>
              {c.hide}
            </Button>
            {!own && !item.deleted && (
              <ReportMessage chatId={chatId} messageId={item.id} disabled={disabled} />
            )}
          </div>
          {!item.deleted && (
            <div className="chat-row">
              {chatEmoji.options.map((emoji) => (
                <Button
                  key={emoji}
                  disabled={disabled}
                  className="chat-icon"
                  aria-label={c.react + ' ' + emoji}
                  onClick={() => change({ action: 'react', emoji })}
                >
                  {emoji}
                </Button>
              ))}
            </div>
          )}
        </details>
      )}
    </li>
  );
}
