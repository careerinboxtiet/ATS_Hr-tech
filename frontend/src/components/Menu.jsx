import { useId, useRef } from 'react';
import { Icon } from './Icon.jsx';

/** A button that opens a small panel. The browser's popover closes it on Escape and on a click outside, and returns focus. */
export function Menu({ label, name, kind = 'secondary', arrow = true, children }) {
  const id = useId();
  const button = useRef(null);
  const panel = useRef(null);
  function place(event) {
    if (event.newState !== 'open') return;
    const at = button.current.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = panel.current;
    const below = at.bottom + 4 + height <= window.innerHeight || at.top < height + 4;
    panel.current.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - width - 8))}px`;
    panel.current.style.top = `${below ? at.bottom + 4 : at.top - height - 4}px`;
  }
  return (
    <>
      <button ref={button} type="button" className={`button button--${kind} button--small menu-button`} popoverTarget={id} aria-label={name}>{label}{arrow && <Icon name="down" />}</button>
      <div ref={panel} id={id} popover="auto" className="popover" onToggle={place}>{typeof children === 'function' ? children(() => panel.current.hidePopover()) : children}</div>
    </>
  );
}
