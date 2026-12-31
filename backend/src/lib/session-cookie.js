import { config } from '#src/config/index.js';

const NAME = 'sid';
// Browsers drop Secure cookies on plain http, which only local development uses.
const options = { httpOnly: true, sameSite: 'lax', path: '/', secure: config.APP_URL.startsWith('https:') };

export const readSessionToken = (req) => req.get('cookie')?.match(/(?:^|;\s*)sid=([\w-]{43})(?:;|$)/)?.[1] ?? null;
export const setSessionCookie = (res, { token, maxAgeSeconds }) =>
  res.cookie(NAME, token, { ...options, maxAge: maxAgeSeconds * 1000 });
export const clearSessionCookie = (res) => res.clearCookie(NAME, options);
