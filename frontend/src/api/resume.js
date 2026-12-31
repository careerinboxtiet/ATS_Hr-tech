import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from './client.js';
import { RESUME_MAX_BYTES } from '../lib/constants.js';

const RESUME = ['resume'];

/** Asks again every 2 seconds while a new upload is being read. */
export const useResume = () =>
  useQuery({
    queryKey: RESUME,
    queryFn: () => api('GET', '/candidate/resume'),
    refetchInterval: ({ state }) => (state.data?.pending?.status === 'queued' ? 2000 : false),
  });

/** Refuses a file that is too large before sending it, with the server's own words. */
export function useUploadResume() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (file) => {
      if (file.size > RESUME_MAX_BYTES) throw new ApiError({ code: 'FILE_TOO_LARGE', message: `This file is too large. The limit is ${RESUME_MAX_BYTES / 1024 / 1024} MB.` });
      const body = new FormData();
      body.append('file', file);
      return api('POST', '/candidate/resume', body);
    },
    // Starts the asking at once, so one failed refresh cannot leave the page waiting for nothing.
    // An answer that was asked for before the upload must not arrive after it and hide it.
    onSuccess: async ({ parseId }, file) => {
      await cache.cancelQueries({ queryKey: RESUME });
      cache.setQueryData(RESUME, (old) => ({ ...old, pending: { parseId, status: 'queued', fileName: file.name } }));
    },
  });
}

/** The candidate's own resume, or with an application id one that HR uploaded. */
export function useSaveDetails(resume, applicationId) {
  const cache = useQueryClient();
  const old = () => { for (const key of applicationId ? ['application', 'applications'] : RESUME) cache.invalidateQueries({ queryKey: [key] }); };
  return useMutation({
    mutationFn: (values) => saveDetails(applicationId ? `/company/applications/${applicationId}/fields` : '/candidate/resume/fields', resume, values),
    // The new score follows within seconds and announces itself (api/live.js).
    onSuccess: old,
  });
}

export function useConfirmResume() {
  const cache = useQueryClient();
  return useMutation({ mutationFn: () => api('POST', '/candidate/resume/confirm'), onSuccess: () => cache.invalidateQueries({ queryKey: RESUME }) });
}

/** Sends only what changed, and names each error after the input it belongs to. */
async function saveDetails(path, resume, values) {
  const { body, names } = detailChanges(resume, values);
  if (!Object.keys(body).length) return resume;
  try {
    return await api('PATCH', path, body);
  } catch (err) {
    if (err.fields) err.fields = Object.fromEntries(Object.entries(err.fields).map(([field, message]) => [names(field), message]));
    throw err;
  }
}

const monthOf = (text) => { const [year, month] = text.split('-').map(Number); return { year: year || 0, month: month || 0 }; };
const sameMonth = (a, b) => a?.year === b?.year && a?.month === b?.month;

function detailChanges(resume, values) {
  const body = {};
  const add = (list, change) => { (body[list] ??= []).push(change); };
  const text = (name) => values[name]?.trim() || null;

  for (const key of DETAIL_KEYS) {
    const value = text(`fields.${key}`);
    if (value !== (resume.fields.find((f) => f.key === key)?.value ?? null)) add('fields', { key, value });
  }
  for (const e of resume.experiences) {
    const at = (field) => `experiences.${e.id}.${field}`;
    const change = {};
    if (text(at('title')) !== e.title) change.title = text(at('title')) ?? '';
    if (text(at('employer')) !== e.employer) change.employer = text(at('employer'));
    const isCurrent = values[at('isCurrent')] === 'on';
    if (isCurrent !== e.isCurrent) change.isCurrent = isCurrent;
    const [start, end] = ['start', 'end'].map((k) => (values[at(k)] ? monthOf(values[at(k)]) : null));
    if (start && !sameMonth(start, e.start)) change.start = start;
    if (!isCurrent && !sameMonth(end, e.end)) change.end = end;
    if (Object.keys(change).length) add('experiences', { id: e.id, ...change });
  }
  for (const e of resume.educations) {
    const change = {};
    for (const key of ['degree', 'fieldOfStudy', 'institute']) {
      const value = text(`educations.${e.id}.${key}`);
      if (value !== e[key]) change[key] = key === 'degree' ? value ?? '' : value;
    }
    if (Object.keys(change).length) add('educations', { id: e.id, ...change });
  }
  // The server says "experiences.0.end.year"; the input is called "experiences.<id>.end".
  const names = (path) => {
    const [list, index, field] = path.split('.');
    const item = body[list]?.[index];
    return list === 'fields' ? `fields.${item?.key}` : `${list}.${item?.id}.${field}`;
  };
  return { body, names };
}

export const DETAIL_KEYS = ['name', 'email', 'phone', 'headline', 'linkedin', 'github', 'portfolio'];
