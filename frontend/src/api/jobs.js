import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { toQuery } from '../lib/query.js';
import { api } from './client.js';

export const useJobs = (filters) => useQuery({ queryKey: ['jobs', filters], queryFn: () => api('GET', `/public/campaigns${toQuery(filters)}`), placeholderData: keepPreviousData });
export const useJob = (slug) => useQuery({ queryKey: ['job', slug], queryFn: () => api('GET', `/public/campaigns/${encodeURIComponent(slug)}`) });
