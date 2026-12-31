import { Outlet } from 'react-router';
import { ThemeSelect } from '../../components/ThemeSelect.jsx';
import { Wordmark } from '../../components/Wordmark.jsx';

/** One centred panel. The apply steps use the wide one. */
export const FocusLayout = ({ wide }) => (
  <div className="washes focus">
    <header className="focus__top"><Wordmark /><ThemeSelect /></header>
    <main className="focus__main"><div className={`panel${wide ? ' panel--wide' : ''}`}><Outlet /></div></main>
  </div>
);
