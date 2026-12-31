import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { toQuery } from '../lib/query.js';
import { api } from './client.js';
import { useChange } from './use-change.js';

const get = (key, path, options) => ({ queryKey: key, queryFn: () => api('GET', path), ...options });
const COMPANIES = '/platform/companies';

export const useActivity = (range) => useQuery(get(['platform-activity', range], `/platform/activity${toQuery(range)}`, { placeholderData: keepPreviousData }));
export const useCompanies = (filters = {}, options) => useQuery(get(['companies', filters], `${COMPANIES}${toQuery(filters)}`, { placeholderData: keepPreviousData, ...options }));
export const useSaveCompany = () => useChange(({ id, ...body }) => (id ? api('PATCH', `${COMPANIES}/${id}`, body) : api('POST', COMPANIES, body)), ['companies', 'platform-activity']);
export const usePlatformCampaigns = (filters) => useQuery(get(['platform-campaigns', filters], `/platform/campaigns${toQuery(filters)}`, { placeholderData: keepPreviousData }));
export const useApplicants = (campaignId, page) => useQuery(get(['platform-applicants', campaignId, page], `/platform/campaigns/${campaignId}/applications${toQuery({ page })}`, { enabled: Boolean(campaignId), placeholderData: keepPreviousData }));

const viewKey = (id) => ['platform-view', id];
/** What the last look at someone showed. Never asked for by itself, and forgotten as soon as the page is left, so every look needs a reason. */
export const useOpened = (id) => useQuery({ queryKey: viewKey(id), queryFn: () => null, enabled: false, gcTime: 0 }).data;
export function useOpen(id) {
  const cache = useQueryClient();
  return useChange((body) => api('POST', `/platform/applications/${id}/view`, body).then((detail) => { cache.setQueryData(viewKey(id), detail); return detail; }), []);
}

export const useUnknownTerms = (filters) => useQuery(get(['unknown-terms', filters], `/platform/unknown-terms${toQuery(filters)}`, { placeholderData: keepPreviousData }));
export const useResolveTerm = () => useChange(({ id, ...body }) => api('POST', `/platform/unknown-terms/${id}/resolve`, body), ['unknown-terms', 'skills']);
