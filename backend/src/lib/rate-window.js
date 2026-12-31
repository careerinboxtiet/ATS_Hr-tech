/**
 * Fixed-window counter.
 * ponytail: in memory, so one API process only. Move to a PostgreSQL table when a second one is added.
 */
const windows = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [key, w] of windows) if (w.resetsAt <= now) windows.delete(key);
}, 60_000).unref();

/** Counts one use. Returns 0 when allowed, otherwise the seconds to wait. */
export function hit(key, max, windowSeconds) {
  const now = Date.now();
  let w = windows.get(key);
  if (!w || w.resetsAt <= now) windows.set(key, (w = { count: 0, resetsAt: now + windowSeconds * 1000 }));
  w.count += 1;
  return w.count > max ? Math.ceil((w.resetsAt - now) / 1000) : 0;
}

export function undo(key) {
  const w = windows.get(key);
  if (w && w.count > 0) w.count -= 1;
}

export const resetRateLimits = () => windows.clear();
