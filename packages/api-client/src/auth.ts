import {
  authRequests,
  authResponses,
  success,
  apiError,
  isRead,
  type Operation,
  type AuthInput,
  type AuthResult,
} from '@lamma/validation';
export async function authRequest<K extends Operation>(
  key: K,
  input: AuthInput<K>,
  csrf?: string,
): Promise<AuthResult<K>> {
  const parsed = authRequests[key].safeParse(input);
  if (!parsed.success) throw Error('INVALID_INPUT');
  const read = isRead(key);
  const query = read
    ? new URLSearchParams(Object.entries(parsed.data).map(([key, value]) => [key, String(value)]))
    : '';
  const response = await fetch('/api/v1/auth/' + key + (query ? '?' + query : ''), {
    method: read ? 'GET' : 'POST',
    cache: 'no-store',
    credentials: 'same-origin',
    headers: read ? {} : { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf ?? '' },
    body: read ? undefined : JSON.stringify(parsed.data),
  });
  const json = await response.json();
  if (!response.ok) throw Error(apiError.parse(json).error.code);
  return success(authResponses[key]).parse(json).data as AuthResult<K>;
}
