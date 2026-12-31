import { useQuery } from '@tanstack/react-query';
import { api } from './client.js';
import { useChange } from './use-change.js';

const PATH = '/me/notifications';
export const useNotifications = () => useQuery({ queryKey: ['notifications', 'latest'], queryFn: () => api('GET', `${PATH}?pageSize=30`) });
export const useUnreadCount = () => useQuery({ queryKey: ['notifications', 'unread'], queryFn: () => api('GET', `${PATH}?unread=1&pageSize=1`), select: (page) => page.total }).data ?? 0;
/** { ids } or { all: true } */
export const useMarkRead = () => useChange((body) => api('POST', `${PATH}/read`, body), ['notifications']);
