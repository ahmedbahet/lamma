'use client';

import { useCallback, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { economy } from '@lamma/api-client';
import { events } from '@lamma/event-contracts';
import { economyCopy, type Locale } from '@lamma/localization';
import { useGameSocket, useSocketEvent } from '../realtime/provider';

export const balanceKey = ['economy', 'balances'] as const;

export function useBalances() {
  return useQuery({
    queryKey: balanceKey,
    queryFn: economy.balances,
    retry: false,
    staleTime: 10000,
  });
}

export function WalletBalance({ locale }: { locale: Locale }) {
  const balance = useBalances();
  const client = useQueryClient();
  const socket = useGameSocket();
  const refresh = useCallback(
    () => void client.invalidateQueries({ queryKey: ['economy'] }),
    [client],
  );
  useSocketEvent(events.walletUpdated, refresh);
  useSocketEvent(events.inventoryChanged, refresh);
  useSocketEvent(events.objectiveClaimed, refresh);
  useEffect(() => {
    socket?.on('connect', refresh);
    return () => {
      socket?.off('connect', refresh);
    };
  }, [socket, refresh]);

  if (balance.error || !balance.data) return null;
  const value = balance.data.earnedCoins;
  const text = new Intl.NumberFormat(locale, {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
  return (
    <bdi
      className="wallet-pill"
      aria-live="polite"
      title={economyCopy[locale].coins + ' ' + value.toLocaleString(locale)}
    >
      {text}
    </bdi>
  );
}
