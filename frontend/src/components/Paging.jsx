import { Link, useSearchParams } from 'react-router';

/** "1–50 of 128" with links, so a page can be shared and Back works. */
export function Paging({ page, pageSize, total }) {
  const [params] = useSearchParams();
  if (total === 0) return null;
  const to = (n) => { const next = new URLSearchParams(params); if (n === 1) next.delete('page'); else next.set('page', n); return `?${next}`; };
  const last = Math.ceil(total / pageSize);
  return (
    <nav className="paging" aria-label="Pages">
      <span>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}</span>
      {page > 1 && <Link className="button button--secondary button--small" to={to(page - 1)}>Previous</Link>}
      {page < last && <Link className="button button--secondary button--small" to={to(page + 1)}>Next</Link>}
    </nav>
  );
}
