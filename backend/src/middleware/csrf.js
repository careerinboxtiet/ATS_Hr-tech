import { config } from '#src/config/index.js';
import { AppError } from '#src/lib/app-error.js';
import { csrfToken, safeEqual } from '#src/lib/crypto.js';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
const refuse = () => new AppError('CSRF_FAILED', 'This page is out of date. Refresh it and try again.');

function originOf(req) {
  const value = req.get('origin') ?? req.get('referer');
  return value && URL.canParse(value) ? new URL(value).origin : null;
}

/** Covers every state-changing request, including the logged-out ones that have no CSRF token. */
export function checkOrigin(req, res, next) {
  if (SAFE.has(req.method) || originOf(req) === config.APP_URL) return next();
  throw refuse();
}

export function checkCsrf(req, res, next) {
  if (SAFE.has(req.method) || !req.sessionToken) return next();
  if (safeEqual(req.get('x-csrf-token') ?? '', csrfToken(req.sessionToken))) return next();
  throw refuse();
}
