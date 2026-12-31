import { useId, useState } from 'react';

/** Click, drop or keyboard. The rules are visible before choosing (Design §6). `disabled` is the reason it cannot be used yet. */
export function FileDrop({ label, rules, accept, multiple, disabled, onFiles }) {
  const id = useId();
  const [over, setOver] = useState(false);
  function drop(event) {
    event.preventDefault();
    setOver(false);
    if (!disabled && event.dataTransfer.files.length) onFiles([...event.dataTransfer.files].slice(0, multiple ? undefined : 1));
  }
  return (
    <div className="drop" data-over={over || undefined} onDragOver={(e) => { e.preventDefault(); setOver(!disabled); }} onDragLeave={() => setOver(false)} onDrop={drop}>
      <input
        id={id} type="file" className="drop__input" accept={accept} multiple={multiple} disabled={Boolean(disabled)} aria-describedby={`${id}-rules`}
        onChange={(e) => { if (e.target.files.length) onFiles([...e.target.files]); e.target.value = ''; }}
      />
      <label htmlFor={id} className="button button--secondary" aria-disabled={Boolean(disabled) || undefined}>{label}</label>
      {disabled && <p>{disabled}</p>}
      <p id={`${id}-rules`} className="field__note">{rules}</p>
    </div>
  );
}
