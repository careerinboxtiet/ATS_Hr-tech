import { Link, useSearchParams } from 'react-router';

/** Tabs live in the address, so reload, Back and shared links open the same one (03 §5.1). */
export function useTab(tabs, param = 'tab') {
  const [params] = useSearchParams();
  const keys = Object.keys(tabs);
  return keys.includes(params.get(param)) ? params.get(param) : keys[0];
}

export function Tabs({ tabs, param = 'tab', label }) {
  const [params] = useSearchParams();
  const current = useTab(tabs, param);
  const to = (key) => { const next = new URLSearchParams(params); next.set(param, key); return `?${next}`; };
  return (
    <nav className="tabs" aria-label={label}>
      {Object.entries(tabs).map(([key, text]) => <Link key={key} to={to(key)} replace preventScrollReset aria-current={key === current ? 'page' : undefined}>{text}</Link>)}
    </nav>
  );
}
