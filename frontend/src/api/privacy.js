import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ME } from './auth.js';
import { API, api, forgetCsrfToken } from './client.js';
import { useChange } from './use-change.js';

export const useConsents = () => useQuery({ queryKey: ['consents'], queryFn: () => api('GET', '/candidate/consents') });
export const useWithdrawConsent = () => useChange((id) => api('POST', `/candidate/consents/${id}/withdraw`, { confirm: true }), ['consents', 'my-applications']);
/** The browser saves the file itself. */
export const DATA_COPY_URL = `${API}/candidate/data-export`;
/** `onSuccess` belongs here and not at the call: the live connection may say the session is over before the answer arrives, and then the form is already gone. */
export const useDeleteAccount = (onSuccess) => useMutation({ mutationFn: ({ password }) => api('POST', '/candidate/deletion-request', { confirm: true, password }), onSuccess });
/** Forgets everything about the person in this tab, once their account is gone. */
export function useForgetMe() {
  const cache = useQueryClient();
  return () => { forgetCsrfToken(); cache.removeQueries({ type: 'inactive' }); cache.setQueryData(ME, null); };
}
