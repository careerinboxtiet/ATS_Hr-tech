import { Link, NavLink, Outlet } from 'react-router';
import { useMe } from '../../api/auth.js';
import { useLive } from '../../api/live.js';
import { AccountMenu } from '../../components/AccountMenu.jsx';
import { Bell } from '../../components/Bell.jsx';
import { OfflineNote } from '../../components/states.jsx';
import { ThemeSelect } from '../../components/ThemeSelect.jsx';
import { Wordmark } from '../../components/Wordmark.jsx';

const CANDIDATE_MENU = { '/jobs': 'Jobs', '/me/applications': 'My applications', '/me/checker': 'Resume checker', '/me/profile': 'Profile' };

/** Public and candidate pages. */
export function PageLayout({ children }) {
  const { data: me } = useMe();
  useLive();
  return (
    <div className="washes">
      <a className="skip button button--secondary" href="#content">Skip to the content</a>
      <header className="page__top">
        <div className="page__bar">
          <Wordmark />
          <nav className="menu" aria-label="Main">
            {Object.entries(me?.role === 'candidate' ? CANDIDATE_MENU : { '/jobs': 'Jobs' }).map(([to, text]) => <NavLink key={to} to={to}>{text}</NavLink>)}
          </nav>
          <div className="page__account">
            <ThemeSelect />
            {me ? <><Bell /><AccountMenu /></> : me === null && (
              <>
                <Link className="button button--plain button--small" to="/login">Log in</Link>
                <Link className="button button--secondary button--small" to="/signup">Sign up</Link>
              </>
            )}
          </div>
        </div>
      </header>
      <main id="content" className="page__main" tabIndex={-1}><OfflineNote />{children ?? <Outlet />}</main>
      <footer className="page__foot"><Link to="/privacy">Privacy notice</Link><Link to="/credits">Credits</Link></footer>
    </div>
  );
}
