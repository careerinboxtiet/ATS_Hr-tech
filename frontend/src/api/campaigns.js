import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toQuery } from '../lib/query.js';
import { API, api } from './client.js';
import { useChange } from './use-change.js';

const PATH = '/company/campaigns';

export const useCampaigns = (filters, options) => useQuery({ ...options, queryKey: ['campaigns', filters], queryFn: () => api('GET', `${PATH}${toQuery(filters)}`), placeholderData: keepPreviousData });
export const useCampaign = (id) => useQuery({ queryKey: ['campaign', id], queryFn: () => api('GET', `${PATH}/${id}`), enabled: Boolean(id) });

/** Puts the campaign from the answer in place and marks every list that shows campaigns or their applicants as old. */
function useCampaignChange(send) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: (data) => {
      const campaign = data?.campaign ?? data;
      if (campaign?.id) cache.setQueryData(['campaign', campaign.id], campaign);
      cache.invalidateQueries({ queryKey: ['campaigns'] });
      cache.invalidateQueries({ queryKey: ['applications'] });
    },
  });
}

/** Reads the description first, so a new campaign starts with the skills and years found in it. Typed values win. */
export const useCreateCampaign = () => useCampaignChange(async ({ title, ...fields }) => {
  const found = {};
  if (fields.jdText) {
    const { title: read, skills, titleMatch: _, problem: __, ...rules } = await api('POST', '/company/jd/parse', { jdText: fields.jdText });
    Object.assign(found, rules, { title: read, skills: skills.map(({ skillId, importance, needsReview }) => ({ skillId, importance, needsReview })) });
  }
  return api('POST', PATH, { ...found, ...fields, title: title || found.title || '' });
});
export const useSaveCampaign = (id) => useCampaignChange((changes) => api('PATCH', `${PATH}/${id}`, changes));
export const usePublishCampaign = (id) => useCampaignChange(() => api('POST', `${PATH}/${id}/publish`));
export const useCloseCampaign = (id) => useCampaignChange(() => api('POST', `${PATH}/${id}/close`));
export const useRescore = (id) => useCampaignChange(() => api('POST', `${PATH}/${id}/rescore`));

export const useAddSkill = () => useMutation({ mutationFn: (body) => api('POST', '/company/skills', body) });

export const usePin = () => useChange(({ id, pinned }) => api(pinned ? 'PUT' : 'DELETE', `${PATH}/${id}/pin`), ['campaigns', 'dashboard']);
const AFTER_SHARING = ['campaigns', 'campaign', 'team', 'dashboard', 'users'];
export const useReassign = () => useChange(async ({ campaignIds, userId }) => { for (const id of campaignIds) await api('PUT', `${PATH}/${id}/owner`, { userId }); }, AFTER_SHARING);
/** The owner first: they are never also one of the people it is shared with. */
export const useSharing = (campaign) => useChange(async ({ ownerId, userIds }) => {
  if (ownerId !== campaign.owner.id) await api('PUT', `${PATH}/${campaign.id}/owner`, { userId: ownerId });
  await api('PUT', `${PATH}/${campaign.id}/members`, { userIds });
}, AFTER_SHARING);
export const exportUrl = (id, { page: _, ...filters }) => `${API}${PATH}/${id}/export${toQuery(filters)}`;
