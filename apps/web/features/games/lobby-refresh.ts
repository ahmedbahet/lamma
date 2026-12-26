import { replaceEqualDeep, type QueryClient } from '@tanstack/react-query';
import type { RoomView } from '@lamma/validation';

// Room notices have no state version. Use them as hints, never overwrite a newer
// HTTP view with a delayed socket delivery or put an invite code in the cache.
export async function refreshLobby(client: QueryClient, id: string, hint: RoomView) {
  if (hint.roomId !== id) return;
  const queryKey = ['games', 'room', id];
  const needsRead = () => {
    const state = client.getQueryState<RoomView>(queryKey);
    if (!state || state.data?.matchId) return false;
    if (!state.data || state.status === 'error') return true;
    const current = { ...state.data };
    const next = { ...hint };
    delete current.code;
    delete next.code;
    return replaceEqualDeep(current, next) !== current;
  };
  if (!needsRead()) return;
  const read = () =>
    client.refetchQueries({ queryKey, exact: true, type: 'active' }, { cancelRefetch: false });
  const inFlight = client.isFetching({ queryKey, exact: true });
  await read();
  // An earlier poll might have started before this change committed. Join it,
  // then share one trailing read only if its response did not cover this hint.
  if (inFlight && client.getQueryState(queryKey)?.status === 'success' && needsRead()) await read();
}
