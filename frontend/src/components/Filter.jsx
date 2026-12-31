import { useEffect, useId, useRef } from 'react';
import { useSearchParams } from 'react-router';

/** Filters live in the address (03 §5). Changing one goes back to the first page and keeps the scroll position. */
export function useFilters() {
  const [params, setParams] = useSearchParams();
  const change = (values) => setParams((old) => {
    const next = new URLSearchParams(old);
    next.delete('page');
    for (const [name, value] of Object.entries(values)) { if (value) next.set(name, value); else next.delete(name); }
    return next;
  }, { replace: true, preventScrollReset: true });
  return [params, change];
}

/** A text or number filter. It applies shortly after typing stops, and follows the address when that changes elsewhere. */
export function FilterInput({ label, value, onChange, ...input }) {
  const id = useId();
  const box = useRef(null);
  const timer = useRef(null);
  const latest = useRef(onChange);
  useEffect(() => { latest.current = onChange; });
  useEffect(() => { if (document.activeElement !== box.current) box.current.value = value; }, [value]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const later = () => { clearTimeout(timer.current); timer.current = setTimeout(() => latest.current(box.current?.value.trim()), 400); };
  return (
    <div className="filter">
      <label htmlFor={id}>{label}</label>
      <input ref={box} id={id} className="input" type="search" autoComplete="off" defaultValue={value} onChange={later} {...input} />
    </div>
  );
}

export function FilterSelect({ label, value, onChange, options }) {
  const id = useId();
  return (
    <div className="filter">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </div>
  );
}
