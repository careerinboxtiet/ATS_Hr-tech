import { useDeferredValue, useId, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useSearch } from '../api/company.js';
import { Icon } from './Icon.jsx';

/** Campaign titles and candidate names this person can see. Enter opens the first one (03 §4.2). */
export function HeaderSearch() {
  const id = useId();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const q = useDeferredValue(text.trim());
  const { data, isPlaceholderData, error } = useSearch(q);
  const found = data ? [
    ...data.campaigns.map((c) => ({ to: `/app/campaigns/${c.id}`, name: c.title, note: 'Campaign' })),
    ...data.candidates.map((c) => ({ to: `/app/applications/${c.applicationId}`, name: c.name, note: c.jobTitle })),
  ] : [];
  const close = () => { setOpen(false); setText(''); };
  const shown = open && q.length > 1 && (data || error);
  function submit(event) {
    event.preventDefault();
    if (shown && found[0] && !isPlaceholderData) { navigate(found[0].to); close(); }
  }
  return (
    <search className="find" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }} onKeyDown={(e) => { if (e.key === 'Escape') close(); }}>
      <form onSubmit={submit}>
        <label htmlFor={id} className="visually-hidden">Search campaigns and candidates</label>
        <Icon name="search" />
        <input id={id} className="input" type="search" autoComplete="off" maxLength={100} placeholder="Search" value={text} onFocus={() => setOpen(true)} onChange={(e) => { setText(e.target.value); setOpen(true); }} />
      </form>
      {shown && (
        <div className="find__found">
          {error ? <p className="popover__note">{error.message}</p> : found.length === 0 ? <p className="popover__note">Nothing found for "{q}".</p> : (
            <ul>{found.map((f) => <li key={f.to}><Link to={f.to} onClick={close}>{f.name}<span className="field__note">{f.note}</span></Link></li>)}</ul>
          )}
        </div>
      )}
      <span role="status" className="visually-hidden">{shown && !error && `${found.length} found`}</span>
    </search>
  );
}
