import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toQuery } from '../lib/query.js';
import { api } from './client.js';

const MINE = ['my-applications'];
const PATH = '/candidate/applications';

export const useMyApplications = (filters = {}, enabled = true) => useQuery({ queryKey: [...MINE, filters], queryFn: () => api('GET', `${PATH}${toQuery(filters)}`), enabled });

/** Asks again while the score is being worked out. */
export const useMyApplication = (id) =>
  useQuery({ queryKey: [...MINE, id], queryFn: () => api('GET', `${PATH}/${id}`), refetchInterval: ({ state }) => (state.data && !state.data.scores.quality ? 3000 : false) });

function useChange(send) {
  const cache = useQueryClient();
  return useMutation({ mutationFn: send, onSettled: () => { cache.invalidateQueries({ queryKey: MINE }); } });
}
export const useApply = () => useChange((body) => api('POST', PATH, body));
export const useWithdraw = (id) => useChange(() => api('POST', `${PATH}/${id}/withdraw`, { confirm: true }));
