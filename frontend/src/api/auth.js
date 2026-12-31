import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { applyTheme } from '../themes/theme.js';
import { api, forgetCsrfToken } from './client.js';

export const ME = ['me'];

function received(me) {
  if (me.theme) applyTheme(me.theme);
  return me;
}

/** Drops what the previous user of this browser had loaded, then stores the new one. */
function startSession(cache, me) {
  cache.removeQueries({ type: 'inactive' });
  cache.setQueryData(ME, received(me));
  return me;
}

/** The logged-in user, or null. */
export const useMe = () =>
  useQuery({
    queryKey: ME,
    staleTime: 60_000,
    queryFn: () => api('GET', '/me').then(received, (err) => {
      if (err.code === 'NOT_LOGGED_IN') return null;
      throw err;
    }),
  });

function useSessionStart(path) {
  const cache = useQueryClient();
  return useMutation({ mutationFn: (body) => api('POST', path, body), onSuccess: (me) => startSession(cache, me) });
}
export const useLogin = () => useSessionStart('/auth/login');
export const useAcceptInvite = () => useSessionStart('/auth/accept-invite');
export const useVerifyEmail = () => useSessionStart('/auth/verify-email');

export const useInvite = (token) =>
  useQuery({
    queryKey: ['invite', token],
    queryFn: () => api('GET', `/auth/invite?token=${encodeURIComponent(token)}`),
    staleTime: Infinity,
    retry: false,
  });

const usePost = (path) => useMutation({ mutationFn: (body) => api('POST', path, body) });
export const useSignup = () => usePost('/auth/signup');
export const useResendVerification = () => usePost('/auth/resend-verification');
export const useForgotPassword = () => usePost('/auth/forgot-password');
export const useResetPassword = () => usePost('/auth/reset-password');

export function useLogout() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: () => api('POST', '/auth/logout'),
    onSuccess: () => {
      forgetCsrfToken();
      cache.removeQueries({ type: 'inactive' });
      cache.setQueryData(ME, null);
    },
  });
}

/** Saves any of { fullName, phone, theme }. */
export function useSaveMe() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (changes) => api('PATCH', '/me', changes),
    onSuccess: (me) => cache.setQueryData(ME, me),
  });
}
