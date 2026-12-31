import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import { Button } from './Button.jsx';
import { Icon } from './Icon.jsx';

const FieldErrors = createContext({});

/**
 * `actions` stand beside the submit button. `blocked` is the reason it cannot be used now.
 * Sends its fields, by name, through a mutation. The server checks them; its messages show at each field
 * and in a summary that takes focus. Inputs keep their own values, so a re-render never loses typing.
 */
export function Form({ mutation, extra, onDone, submitLabel, submitKind, busyLabel, actions, blocked, children }) {
  const { error, isPending } = mutation;
  const form = useRef(null);
  const summary = useRef(null);
  useEffect(() => { if (error) summary.current.focus(); }, [error]);

  function submit(event) {
    event.preventDefault();
    if (isPending || blocked) return;
    const values = { ...Object.fromEntries(new FormData(event.currentTarget)), ...extra };
    mutation.mutate(values, { onSuccess: (data) => onDone?.(data, values) });
  }

  return (
    <form ref={form} className="form" noValidate onSubmit={submit}>
      {error && (
        <div ref={summary} className="form__error" role="alert" tabIndex={-1}>
          {error.fields ? <FieldLinks fields={error.fields} form={form} /> : <p>{error.message}</p>}
          {error.code === 'INTERNAL' && <p>If it continues, share this code: <span className="state__code">{error.requestId}</span></p>}
        </div>
      )}
      <FieldErrors value={error?.fields ?? {}}>{children}</FieldErrors>
      {blocked && <p id="blocked" className="field__note" role="status">{blocked}</p>}
      <div className="form__actions">
        <Button type="submit" kind={submitKind} busy={isPending} busyLabel={busyLabel} {...(blocked && { 'aria-disabled': true, 'aria-describedby': 'blocked' })}>{submitLabel}</Button>
        {actions}
      </div>
    </form>
  );
}

/** In the order of the form, not of the server's checks. */
function inFormOrder(fields, form) {
  const names = [...(form.current?.elements ?? [])].map((el) => el.name);
  return Object.entries(fields).sort(([a], [b]) => names.indexOf(a) - names.indexOf(b));
}

const FieldLinks = ({ fields, form }) => (
  <ul>
    {inFormOrder(fields, form).map(([name, message]) => {
      const input = form.current?.elements[name];
      return (
        <li key={name}>
          {input ? <a href={`#${input.id}`} onClick={(e) => { e.preventDefault(); input.focus(); }}>{message}</a> : message}
        </li>
      );
    })}
  </ul>
);

/** `rows` makes it a text box, `options` ([value, label] pairs) a list. `check` marks a value we are not sure of. */
export function Field({ label, name, type = 'text', help, optional, options, check, ...input }) {
  const id = useId();
  const error = useContext(FieldErrors)[name];
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === 'password';
  const Control = input.rows ? 'textarea' : options ? 'select' : 'input';
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>{label}{optional && ' (optional)'}</label>
      <div className={`field__box${isPassword ? ' field__box--reveal' : ''}`}>
        <Control
          id={id} name={name} type={Control === 'input' ? (revealed ? 'text' : type) : undefined} className={`input${check ? ' input--check' : ''}`}
          aria-invalid={Boolean(error)} aria-describedby={error || help || check ? `${id}-note` : undefined} {...input}
        >
          {options?.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </Control>
        {isPassword && (
          <button type="button" className="field__reveal" onClick={() => setRevealed(!revealed)}>
            {revealed ? 'Hide' : 'Show'}<span className="visually-hidden"> password</span>
          </button>
        )}
      </div>
      {error
        ? <p id={`${id}-note`} className="field__note field__note--error"><Icon name="warning" />{error}</p>
        : check ? <p id={`${id}-note`} className="field__note field__note--check"><Icon name="warning" />Please check</p>
          : help && <p id={`${id}-note`} className="field__note">{help}</p>}
    </div>
  );
}

/** One tick box with its error. */
export function Tick({ label, name, ...input }) {
  const id = useId();
  const error = useContext(FieldErrors)[name];
  return (
    <div className="field">
      <label className="tickbox"><input id={id} type="checkbox" name={name} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-note` : undefined} {...input} />{label}</label>
      {error && <p id={`${id}-note`} className="field__note field__note--error"><Icon name="warning" />{error}</p>}
    </div>
  );
}
