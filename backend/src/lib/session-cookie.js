import { config } from '#src/config/index.js';

const NAME = 'sid';
// Other apps on the same website do not get it.
// Browsers drop Secure cookies on plain http, which only local development uses.
const options = { httpOnly: true, sameSite: 'lax', path: new URL(config.APP_URL).pathname, secure: config.APP_URL.startsWith('https:') };

export const readSessionToken = (req) => req.get('cookie')?.match(/(?:^|;\s*)sid=([\w-]{43})(?:;|$)/)?.[1] ?? null;
export const setSessionCookie = (res, { token, maxAgeSeconds }) =>
  res.cookie(NAME, token, { ...options, maxAge: maxAgeSeconds * 1000 });
export const clearSessionCookie = (res) => res.clearCookie(NAME, options);
