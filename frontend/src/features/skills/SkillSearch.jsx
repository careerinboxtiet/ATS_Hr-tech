import { useDeferredValue, useId, useState } from 'react';
import { useSkillSearch } from '../../api/company.js';
import { Button } from '../../components/Button.jsx';

/** Type a few letters, then choose one of the skills that match. */
export function SkillSearch({ label, without = [], onPick }) {
  const id = useId();
  const [text, setText] = useState('');
  const q = useDeferredValue(text.trim());
  const found = (useSkillSearch(q).data?.items ?? []).filter((s) => !without.includes(s.id));
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>{label}</label>
      {/* Enter would send the form around it. */}
      <input id={id} className="input" type="search" autoComplete="off" maxLength={60} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} aria-describedby={`${id}-help`} />
      <p id={`${id}-help`} className="field__note">Type two letters or more, then choose from the list</p>
      {q.length > 1 && <div className="chips">{found.map((s) => <Button key={s.id} kind="secondary" size="small" onClick={() => { onPick(s); setText(''); }}>{s.name}</Button>)}</div>}
    </div>
  );
}
