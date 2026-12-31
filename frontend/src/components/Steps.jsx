import { Link, useSearchParams } from 'react-router';

/** Where someone is in a longer form. `open` says which steps can be visited now. */
export function Steps({ steps, current, open = () => true }) {
  const [params] = useSearchParams();
  const to = (key) => { const next = new URLSearchParams(params); next.set('step', key); return `?${next}`; };
  return (
    <ol className="steps">
      {Object.entries(steps).map(([key, text], i) => (
        <li key={key} aria-current={key === current ? 'step' : undefined}>
          <span className="steps__number" aria-hidden="true">{i + 1}</span>
          {key !== current && open(key) ? <Link to={to(key)}>{text}</Link> : <span>{text}</span>}
        </li>
      ))}
    </ol>
  );
}
