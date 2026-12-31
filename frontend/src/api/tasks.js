import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { toQuery } from '../lib/query.js';
import { api } from './client.js';
import { useChange } from './use-change.js';

const PATH = '/company/tasks';
export const useTasks = (filters) => useQuery({ queryKey: ['tasks', filters], queryFn: () => api('GET', `${PATH}${toQuery(filters)}`), placeholderData: keepPreviousData });
/** With an id it changes that task, without one it makes a new one. */
export const useSaveTask = () => useChange(({ id, ...body }) => (id ? api('PATCH', `${PATH}/${id}`, body) : api('POST', PATH, body)), ['tasks', 'team']);
