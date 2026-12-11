import { useQuery } from '@tanstack/react-query';
import { authRequest } from '@lamma/api-client';
import type { AuthInput, Operation } from '@lamma/validation';
export function useAccount() {
  return useQuery({
    queryKey: ['auth', 'bootstrap'],
    queryFn: () => authRequest('bootstrap', {}),
    retry: false,
    staleTime: 30000,
  });
}
export async function submit<K extends Operation>(key: K, data: AuthInput<K>) {
  const { csrf } = await authRequest('bootstrap', {});
  return authRequest(key, data, csrf);
}
