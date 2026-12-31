import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { toQuery } from '../lib/query.js';
import { useMe } from './auth.js';
import { api } from './client.js';
import { useChange } from './use-change.js';

const get = (key, path, options) => ({ queryKey: key, queryFn: () => api('GET', path), ...options });

export const useDashboard = (view, range = {}) => useQuery(get(['dashboard', view, range], `/company/dashboard${toQuery({ view, ...range })}`, { placeholderData: keepPreviousData }));
export const useTeam = () => useQuery(get(['team'], '/company/team'));
export const useSearch = (q) => useQuery(get(['search', q], `/company/search${toQuery({ q })}`, { enabled: q.length > 1, placeholderData: keepPreviousData }));
export const useSendMessage = () => useChange((body) => api('POST', '/company/messages', body), []);
export const useSendNotices = () => useChange(() => api('POST', '/company/emails/notices'), ['dashboard']);
/** The Platform Owner has the same screens for the whole platform. */
const useArea = () => (useMe().data.role === 'platform_owner' ? '/platform' : '/company');
export const useAuditLog = (filters) => useQuery(get(['audit', filters], `${useArea()}/audit-logs${toQuery(filters)}`, { placeholderData: keepPreviousData }));

/** Everyone who works or worked here. Only for a SuperAdmin. */
export const useUsers = ({ enabled = true } = {}) => useQuery(get(['users'], '/company/users', { enabled }));
export const useInviteUser = () => useChange((body) => api('POST', '/company/users', body), ['users', 'team']);
export const useInviteAgain = () => useChange((id) => api('POST', `/company/users/${id}/invite`), []);
export const useChangeUser = () => useChange(({ id, ...changes }) => api('PATCH', `/company/users/${id}`, changes), ['users', 'team', 'dashboard']);

/** Who this person may give work to: themselves, and for leaders the others too. @returns [id, name] pairs, oneself first */
export function usePeople() {
  const { data: me } = useMe();
  const { data = [] } = useQuery(me.role === 'superadmin'
    ? get(['users'], '/company/users', { select: (users) => users.filter((u) => u.status === 'active') })
    : get(['team'], '/company/team', { enabled: me.role === 'head_hr', select: (team) => team.map((row) => row.user) }));
  return [[me.id, `${me.fullName} (you)`], ...data.filter((u) => u.id !== me.id).map((u) => [u.id, u.name])];
}

export const useSettings = () => useQuery(get(['settings'], '/company/settings'));
export const useSaveSettings = () => useChange((body) => api('PATCH', '/company/settings', body), ['settings', 'dashboard']);
export const useRetentionPreview = () => useChange(({ months }) => api('GET', `/company/settings/retention-preview${toQuery({ months })}`), []);
export const useTestEmail = () => useChange((body) => api('POST', '/company/settings/smtp/test', body), []);
export const useTemplates = () => useQuery(get(['templates'], '/company/email-templates'));
export const useTemplate = (key) => useQuery(get(['templates', key], `/company/email-templates/${key}`));
/** Without a body it goes back to the default text. */
export const useSaveTemplate = (key) => useChange((body) => api(body ? 'PATCH' : 'DELETE', `/company/email-templates/${key}`, body), ['templates']);

export const useSkills = (filters) => useQuery(get(['skills', filters], `${useArea()}/skills${toQuery(filters)}`, { placeholderData: keepPreviousData }));
/** A few skills for the words someone types. */
export const useSkillSearch = (q) => useQuery(get(['skills', q], `${useArea()}/skills${toQuery({ q, pageSize: 8 })}`, { enabled: q.length > 1, placeholderData: keepPreviousData }));
export const useSkillUsage = (id) => useQuery(get(['skill-usage', id], `${useArea()}/skills/${id}/usage`, { enabled: Boolean(id) }));
export function useSaveSkill() {
  const area = useArea();
  return useChange(({ id, ...body }) => (id ? api('PATCH', `${area}/skills/${id}`, body) : api('POST', `${area}/skills`, body)), ['skills', 'campaign']);
}
export function useMergeSkill(id) {
  const area = useArea();
  return useChange((body) => api('POST', `${area}/skills/${id}/merge`, body), ['skills', 'skill-usage', 'campaign']);
}
