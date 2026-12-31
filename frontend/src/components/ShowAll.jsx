import { useState } from 'react';
import { Button } from './Button.jsx';

/** The first few items, then the rest on request. */
export function ShowAll({ items, render, className, limit = 5 }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul className={className}>{(all ? items : items.slice(0, limit)).map((item, i) => <li key={i}>{render(item)}</li>)}</ul>
      {items.length > limit && !all && <Button kind="plain" size="small" onClick={() => setAll(true)}>Show all {items.length}</Button>}
    </>
  );
}
