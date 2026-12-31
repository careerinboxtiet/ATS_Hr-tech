import { NavLink, Outlet } from 'react-router';
import { SECTIONS } from '../../lib/settings.js';

export const SettingsLayout = () => (
  <>
    <nav className="tabs" aria-label="Settings">{Object.entries(SECTIONS).map(([key, text]) => <NavLink key={key} to={`/app/settings/${key}`}>{text}</NavLink>)}</nav>
    <Outlet />
  </>
);
