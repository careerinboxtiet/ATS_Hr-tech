import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toQuery } from '../lib/query.js';
import { API, api } from './client.js';
import { useChange } from './use-change.js';

const PATH = '/company/applications';
const list = (campaignId, filters) => ({
  queryKey: ['applications', campaignId, filters], queryFn: () => api('GET', `/company/campaigns/${campaignId}/applications${toQuery(filters)}`),
});

/** Asks again while someone waits for a first score, or while `rescoring` replaces old ones. */
export const useApplications = (campaignId, filters, { rescoring = false, enabled = true } = {}) =>
  useQuery({ ...list(campaignId, filters), enabled, placeholderData: keepPreviousData,
    refetchInterval: ({ state: { data } }) => (data && (data.unscoredCount > 0 || (rescoring && data.olderRulesCount > 0)) ? 3000 : false) });

export const useApplication = (id) => useQuery({ queryKey: ['application', id], queryFn: () => api('GET', `${PATH}/${id}`), enabled: Boolean(id) });
export const usePositions = (id) => useQuery({ queryKey: ['positions', id], queryFn: () => api('GET', `${PATH}/${id}/resume/positions`), staleTime: Infinity });
export const useHistory = (id) => useQuery({ queryKey: ['history', id], queryFn: () => api('GET', `${PATH}/${id}/history`) });
/** `view` shows the file on the page, without it the browser saves the file. Both are recorded. */
export const resumeUrl = (id, { view } = {}) => `${API}${PATH}/${id}/resume${view ? '?view=1' : ''}`;

export const useEmailPreview = (id, message) =>
  useQuery({ queryKey: ['email-preview', id, message], queryFn: () => api('POST', `${PATH}/${id}/email/preview`, message), enabled: Boolean(message), placeholderData: keepPreviousData });

/** One person or several from one campaign. The stage each was shown in goes along, so a colleague's move is never overwritten (HR-06.6). */
export function useMove(campaignId) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ people, ...move }) => (people.length === 1
      ? api('POST', `${PATH}/${people[0].id}/stage`, { expectedStage: people[0].stage, ...move }).then(() => ({ moved: [people[0].id], skipped: [] }))
      : api('POST', `/company/campaigns/${campaignId}/bulk-stage`, { items: people.map((p) => ({ applicationId: p.id, expectedStage: p.stage })), ...move })),
    // Not awaited: a row that leaves the list takes its button with it, and the message must still appear.
    onSettled: () => { for (const key of ['applications', 'application', 'history', 'campaign', 'campaigns']) cache.invalidateQueries({ queryKey: [key] }); },
  });
}

export const useNotes = (id) => useQuery({ queryKey: ['notes', id], queryFn: () => api('GET', `${PATH}/${id}/notes`) });
function useNoteChange(id, send) {
  const cache = useQueryClient();
  return useMutation({ mutationFn: send, onSuccess: () => cache.invalidateQueries({ queryKey: ['notes', id] }) });
}
export const useAddNote = (id) => useNoteChange(id, (body) => api('POST', `${PATH}/${id}/notes`, body));
export const useChangeNote = (id) => useNoteChange(id, ({ noteId, ...changes }) => api('PATCH', `/company/notes/${noteId}`, changes));

export const useAllCandidates = (filters) => useQuery({ queryKey: ['candidates', filters], queryFn: () => api('GET', `/company/candidates${toQuery(filters)}`), placeholderData: keepPreviousData });
export const useTopCandidates = () => useQuery({ queryKey: ['candidates', 'top'], queryFn: () => api('GET', '/company/top-candidates') });
export const useSendEmail = (id) => useChange((message) => api('POST', `${PATH}/${id}/email`, message), ['history']);
export const useResendEmail = () => useChange((emailId) => api('POST', `/company/emails/${emailId}/resend`), ['history', 'dashboard']);
