import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Button } from './Button.jsx';

const ToastContext = createContext(null);
/** toast('Saved.') or toast('Moved to Interview.', { label: 'Undo', onClick }) */
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const show = useCallback((text, action) => setToasts((all) => [...all, { id: crypto.randomUUID(), text, action }]), []);
  const close = useCallback((id) => setToasts((all) => all.filter((t) => t.id !== id)), []);
  return (
    <ToastContext value={show}>
      {children}
      <div className="toasts" role="status">
        {toasts.map((t) => <Toast key={t.id} {...t} onClose={() => close(t.id)} />)}
      </div>
    </ToastContext>
  );
}

function Toast({ text, action, onClose }) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held) return undefined;
    const timer = setTimeout(onClose, 5000);
    return () => clearTimeout(timer);
  }, [held]);
  const hold = () => setHeld(true);
  const release = () => setHeld(false);
  return (
    <div className="toast" onMouseEnter={hold} onMouseLeave={release} onFocus={hold} onBlur={release}>
      <p>{text}</p>
      {action && <Button kind="plain" size="small" onClick={() => { action.onClick(); onClose(); }}>{action.label}</Button>}
    </div>
  );
}
