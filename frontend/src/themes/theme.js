import { useSyncExternalStore } from 'react';
import { DEFAULT_THEME, THEMES } from '../lib/constants.js';

const listeners = new Set();
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const currentTheme = () => document.documentElement.dataset.theme ?? DEFAULT_THEME;

export const useTheme = () => useSyncExternalStore(subscribe, currentTheme);

/** Applies at once and remembers it, so the next page load starts with it before the first paint. */
export function applyTheme(theme) {
  if (!THEMES.includes(theme)) return;
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem('ats-theme', theme);
  } catch {
    // Storage is blocked. The theme still applies until the page is closed.
  }
  listeners.forEach((listener) => listener());
}
