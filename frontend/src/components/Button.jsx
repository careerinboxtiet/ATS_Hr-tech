/** Ignores presses while busy. It stays focusable, so keyboard users do not lose their place. */
export function Button({ kind = 'primary', size, busy = false, busyLabel = 'Saving…', type = 'button', onClick, children, ...rest }) {
  const classes = ['button', `button--${kind}`, size && `button--${size}`].filter(Boolean).join(' ');
  return (
    <button type={type} className={classes} aria-disabled={busy || undefined} onClick={busy ? (e) => e.preventDefault() : onClick} {...rest}>
      <span className="button__label">
        <span data-shown={!busy}>{children}</span>
        <span data-shown={busy}>{busyLabel}</span>
      </span>
    </button>
  );
}
