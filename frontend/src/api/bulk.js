import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toQuery } from '../lib/query.js';
import { API, api, ApiError } from './client.js';

const ITEMS = '/company/bulk-upload-items';
const uploadsOf = (campaignId) => `/company/campaigns/${campaignId}/bulk-uploads`;
export const isWorking = (upload) => ['expanding', 'processing'].includes(upload?.status);

export const useUploads = (campaignId) => useQuery({ queryKey: ['uploads', campaignId], queryFn: () => api('GET', uploadsOf(campaignId)) });
/** Asks again every 2 seconds while files are being read. */
export const useUpload = (id, page) => useQuery({
  queryKey: ['upload', id, page], queryFn: () => api('GET', `/company/bulk-uploads/${id}${toQuery({ page })}`), placeholderData: keepPreviousData, refetchInterval: ({ state }) => (isWorking(state.data) ? 2000 : false) });
export const useAttention = (campaignId, filters) => useQuery({
  queryKey: ['attention', campaignId, filters], queryFn: () => api('GET', `/company/campaigns/${campaignId}/needs-attention${toQuery(filters)}`), placeholderData: keepPreviousData });
export const useBulkItem = (id) => useQuery({ queryKey: ['bulk-item', id], queryFn: () => api('GET', `${ITEMS}/${id}`), enabled: Boolean(id) });
export const itemFileUrl = (id) => `${API}${ITEMS}/${id}/file`;

export const isZip = (file) => /\.zip$/i.test(file.name);
export function useStartUpload(campaignId) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ sourceNote, files }) => {
      if (files.length > 1 && files.some(isZip)) throw new ApiError({ code: 'VALIDATION_FAILED', message: 'Upload one ZIP by itself, or choose only PDF and DOCX files.' });
      const body = new FormData();
      // First, because the server stores nothing before it knows the source.
      body.append('sourceNote', sourceNote);
      for (const file of files) body.append(isZip(file) ? 'zip' : 'files', file);
      return api('POST', uploadsOf(campaignId), body);
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: ['uploads', campaignId] }),
  });
}

/** Everything that shows uploaded files or counts them. */
export const AFTER_FILES = ['uploads', 'upload', 'attention', 'campaign', 'campaigns', 'applications', 'application'];
export function useResolve(id) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (body) => api('POST', `${ITEMS}/${id}/resolve`, body),
    // Not awaited: the row leaves the list and takes its button with it.
    onSettled: () => { for (const key of AFTER_FILES) cache.invalidateQueries({ queryKey: [key] }); },
  });
}
