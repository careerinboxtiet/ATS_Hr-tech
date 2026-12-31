/** Only paths on this site: `?next=https://evil.example` or `//evil.example` must not redirect anyone. */
export function safeNext(next) {
  if (!next?.startsWith('/')) return null;
  const url = new URL(next, window.location.origin);
  return url.origin === window.location.origin ? url.pathname + url.search : null;
}

const KEY = 'next';
/** Remembers where someone was going, because the link in the email opens a new tab. */
export function rememberNext(next) {
  try { if (safeNext(next)) localStorage.setItem(KEY, next); } catch { /* Storage is blocked. They land on their home page instead. */ }
}
export function takeNext() {
  try {
    const next = safeNext(localStorage.getItem(KEY));
    // Later, not now: React may run this twice.
    setTimeout(() => localStorage.removeItem(KEY));
    return next;
  } catch { return null; }
}
