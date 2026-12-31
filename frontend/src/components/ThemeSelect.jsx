import { useId } from 'react';
import { useMe, useSaveMe } from '../api/auth.js';
import { THEME_LABELS, THEMES } from '../lib/constants.js';
import { applyTheme, useTheme } from '../themes/theme.js';
import { useToast } from './Toast.jsx';

export function ThemeSelect() {
  const id = useId();
  const theme = useTheme();
  const { data: me } = useMe();
  const save = useSaveMe();
  const toast = useToast();

  function choose(event) {
    applyTheme(event.target.value);
    if (me) save.mutate({ theme: event.target.value }, { onError: () => toast("We couldn't save this theme to your account.") });
  }
  return (
    <div className="theme-select">
      <label htmlFor={id}>Theme</label>
      <select id={id} className="select" value={theme} onChange={choose}>
        {THEMES.map((name) => <option key={name} value={name}>{THEME_LABELS[name]}</option>)}
      </select>
    </div>
  );
}
