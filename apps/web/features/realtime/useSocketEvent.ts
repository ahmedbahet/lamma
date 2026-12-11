'use client';
import { useEffect } from 'react';
import { verificationUpdated } from '@lamma/event-contracts';
import type { AuthInput } from '@lamma/validation';

// Only the challenge ID and purpose are in the URL. The server selects the recipient by cookie.
export function useSocketEvent(
  challenge: AuthInput<'verification/status'> | undefined,
  refresh: () => void,
) {
  useEffect(() => {
    if (!challenge || !window.EventSource) return;
    const stream = new EventSource(
      '/api/v1/auth/verification/events?' + new URLSearchParams(challenge),
    );
    stream.onmessage = (e) => {
      try {
        const event = verificationUpdated.parse(JSON.parse(e.data));
        if (event.aggregateId === challenge.id && event.payload.status === 'verified') refresh();
      } finally {
        stream.close();
      }
    };
    stream.onerror = () => stream.close();
    return () => stream.close();
  }, [challenge, refresh]);
}
