import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

export function useStartCheck() {
  const cache = useQueryClient();
  return useMutation({ mutationFn: (body) => api('POST', '/candidate/checks', body), onSettled: () => cache.invalidateQueries({ queryKey: ['resume'] }) });
}

export const useCheck = (id) =>
  useQuery({
    queryKey: ['check', id],
    queryFn: () => api('GET', `/candidate/checks/${id}`),
    refetchInterval: ({ state }) => (state.data?.status === 'pending' ? 2000 : false),
  });
