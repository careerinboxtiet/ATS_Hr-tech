import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router';
import { useMe } from '../api/auth.js';
import { HomePage } from '../features/home/HomePage.jsx';
import { ErrorState, NoAccess, Skeleton } from '../components/states.jsx';
import { ROLE_HOME } from '../lib/constants.js';
import { safeNext } from '../lib/safe-next.js';

function useGuard(decide) {
  const { data: me, error, isPending, refetch } = useMe();
  if (isPending) return <Skeleton />;
  if (me === undefined) return <ErrorState error={error} onRetry={refetch} />;
  return decide(me);
}

/** The API checks every request again; this only decides what to draw. */
export function RequireRole({ roles }) {
  const { pathname, search } = useLocation();
  return useGuard((me) => {
    if (!me) return <Navigate replace to={`/login?next=${encodeURIComponent(pathname + search)}`} />;
    return roles.includes(me.role) ? <Outlet /> : <NoAccess />;
  });
}

/** Also what moves someone on after a login: the session appears and this sends them to `next` or their home. */
export function LoggedOutOnly() {
  const [params] = useSearchParams();
  return useGuard((me) => (me ? <Navigate replace to={safeNext(params.get('next')) ?? ROLE_HOME[me.role]} /> : <Outlet />));
}

/** "/" is the home page for a visitor. Everyone else goes to the home of their role. */
export const Root = () => useGuard((me) => (me ? <Navigate replace to={ROLE_HOME[me.role]} /> : <HomePage />));
