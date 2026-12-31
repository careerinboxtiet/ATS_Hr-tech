import { useEffect, useId, useRef } from 'react';

/** The browser's own dialog: it traps focus, closes on Escape and returns focus to the button that opened it. */
export function Dialog({ open, onClose, title, children, actions, size }) {
  const dialog = useRef(null);
  const titleId = useId();
  useEffect(() => {
    if (open) dialog.current.showModal();
    else dialog.current.close();
  }, [open]);
  return (
    <dialog ref={dialog} className={`dialog${size ? ` dialog--${size}` : ''}`} aria-labelledby={titleId} onClose={onClose}>
      <h2 id={titleId}>{title}</h2>
      {children}
      {actions && <div className="dialog__actions">{actions}</div>}
    </dialog>
  );
}
