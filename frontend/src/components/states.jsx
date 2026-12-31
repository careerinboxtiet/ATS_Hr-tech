import { useSyncExternalStore } from 'react';
import { Link } from 'react-router';
import { Button } from './Button.jsx';
import { PageTitle } from './PageTitle.jsx';

/** CSS keeps it invisible for the first 300 ms, so quick answers never flash it. */
export const Skeleton = ({ lines = 4 }) => (
  <div className="skeleton" role="status">
    <span className="visually-hidden">Loading…</span>
    {Array.from({ length: lines }, (_, i) => <div key={i} className="skeleton__bar" />)}
  </div>
);

/** For a query: its loading, missing and error states, then its data. */
export function Loaded({ query, lines, children }) {
  if (query.isPending) return <Skeleton lines={lines} />;
  if (query.data !== undefined) return children(query.data);
  return ['NOT_FOUND', 'VALIDATION_FAILED'].includes(query.error.code) ? <NoAccess /> : <ErrorState error={query.error} onRetry={query.refetch} />;
}

/** One line on why it is empty, and one action. */
export const EmptyState = ({ children, action }) => (
  <div className="state"><p>{children}</p>{action}</div>
);

export const ErrorState = ({ error, onRetry }) => (
  <div className="state" role="alert">
    <p>
      {error.message}
      {error.requestId && <> If it continues, share this code: <span className="state__code">{error.requestId}</span></>}
    </p>
    {onRetry && <Button kind="secondary" onClick={onRetry}>Try again</Button>}
  </div>
);

const watchOnline = (tell) => {
  for (const event of ['online', 'offline']) window.addEventListener(event, tell);
  return () => { for (const event of ['online', 'offline']) window.removeEventListener(event, tell); };
};
export const OfflineNote = () => <div role="alert" className="offline">{!useSyncExternalStore(watchOnline, () => navigator.onLine) && <p className="notice">You're offline. Changes are not being saved.</p>}</div>;

/** The same words for "does not exist" and "not yours", so nothing is given away. */
export const NoAccess = () => (
  <div className="state">
    <PageTitle tab="Page not found">We can't find this page, or you don't have access to it.</PageTitle>
    <Link className="button button--secondary" to="/">Go to your home page</Link>
  </div>
);
