'use client';

import { useContext, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { chats, economy } from '@lamma/api-client';
import { economyCopy } from '@lamma/localization';
import { Button } from '@lamma/ui';
import type { CoinPurchase } from '@lamma/validation';
import { LocaleContext } from '../shell';
import { EconomyFeedback, EconomyRead } from '../economy/page';
import { clientId } from './common';

export function GiftPicker({
  chatId,
  disabled,
  onSent,
}: {
  chatId: string;
  disabled: boolean;
  onSent: () => void;
}) {
  const locale = useContext(LocaleContext);
  const c = economyCopy[locale];
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const catalog = useQuery({
    queryKey: ['economy', 'catalog'],
    queryFn: economy.catalog,
    enabled: open,
    retry: false,
  });
  const send = useMutation({
    mutationFn: (input: CoinPurchase) => chats.sendGift(chatId, input),
    onSuccess: () => {
      setOpen(false);
      onSent();
      void client.invalidateQueries({ queryKey: ['economy'] });
    },
    onError: (error) => {
      if (error.message === 'PRICE_CHANGED') void catalog.refetch();
    },
  });
  const gifts = catalog.data?.items.filter(({ giftable }) => giftable) ?? [];
  return (
    <div>
      <Button
        aria-expanded={open}
        disabled={disabled || send.isPending}
        onClick={() => setOpen(!open)}
      >
        {c.chooseGift}
      </Button>
      {open && (
        <div className="chat-gift-options">
          <EconomyRead query={catalog} empty={!gifts.length}>
            {gifts.map((item) => (
              <Button
                key={item.id}
                disabled={disabled || send.isPending}
                aria-label={c.sendGift + ' ' + c.products[item.code].name}
                onClick={() =>
                  send.mutate({
                    productId: item.id,
                    priceVersion: item.priceVersion,
                    requestId: clientId(),
                  })
                }
              >
                <span>{c.products[item.code].name}</span>
                <span>
                  {item.amount.toLocaleString(locale)} {c.coins}
                </span>
              </Button>
            ))}
          </EconomyRead>
        </div>
      )}
      <EconomyFeedback
        mutation={send}
        success={c.giftSent}
        retry={send.variables && !disabled ? () => send.mutate(send.variables!) : undefined}
      />
    </div>
  );
}
