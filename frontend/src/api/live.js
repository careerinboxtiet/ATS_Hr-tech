import { API } from './client.js';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { ME, useMe } from './auth.js';

const COUNTS = ['campaign', 'campaigns', 'dashboard', 'team', 'candidates'];
/** What to ask for again when the server says something happened (04 §12). */
const CHANGES = {
  'notification.new': ['notifications', 'tasks'],
  'notification.read': ['notifications'],
  'application.new': ['applications', ...COUNTS],
  'application.stage': ['applications', 'application', 'history', 'my-applications', ...COUNTS],
  'score.ready': ['applications', 'application', 'my-applications', 'candidates'],
  'resume.parsed': ['resume'],
  'check.ready': ['check'],
  'bulk.progress': ['upload', 'uploads', 'attention', 'campaign'],
};
const EVERYTHING = [...new Set(Object.values(CHANGES).flat())];
/** Five hundred resumes finishing together become one question a second, not five hundred. */
const GATHER_MS = 1000;
const RETRY_MS = 10_000;

/** Keeps one stream open while someone is logged in. The event only names what changed; the data comes through the normal requests. */
export function useLive() {
  const { data: me } = useMe();
  const cache = useQueryClient();
  useEffect(() => {
    if (!me) return undefined;
    let source;
    let gathering;
    let retry;
    let wasOpen = false;
    const kinds = new Set();
    const ask = (list) => {
      for (const kind of list) kinds.add(kind);
      gathering ??= setTimeout(() => {
        gathering = undefined;
        for (const kind of kinds) cache.invalidateQueries({ queryKey: [kind] });
        kinds.clear();
      }, GATHER_MS);
    };
    function connect() {
      source = new EventSource(`${API}/events`);
      for (const [type, list] of Object.entries(CHANGES)) source.addEventListener(type, () => ask(list));
      source.addEventListener('session.revoked', () => cache.invalidateQueries({ queryKey: ME }));
      // Nobody told us what happened while the connection was away.
      source.onopen = () => { if (wasOpen) ask(EVERYTHING); wasOpen = true; };
      // The browser connects again by itself, unless the server refused. Then the session may be over.
      source.onerror = () => {
        if (source.readyState !== EventSource.CLOSED) return;
        cache.invalidateQueries({ queryKey: ME });
        retry = setTimeout(connect, RETRY_MS);
      };
    }
    connect();
    return () => { source.close(); clearTimeout(gathering); clearTimeout(retry); };
  }, [me?.id]);
}
