import { AppError } from '#src/lib/app-error.js';
import { normalizeEmail } from '#src/lib/crypto.js';
import { hit, undo } from '#src/lib/rate-window.js';

const MINUTE = 60;
const HOUR = 60 * MINUTE;

export const byIp = (req) => `ip:${req.ip}`;
export const byEmail = (req) => (typeof req.body?.email === 'string' ? `email:${normalizeEmail(req.body.email)}` : null);
/** The person, not the session: logging in again gives no new tries. */
const byUser = (req) => (req.ctx.userId ? `user:${req.ctx.userId}` : byIp(req));

/** Values from 04 §11: [key, max, window in seconds]. */
const LIMITS = {
  api: [[byUser, 600, 5 * MINUTE]],
  login: [[byEmail, 10, 15 * MINUTE], [byIp, 10, 15 * MINUTE]],
  signup: [[byIp, 5, HOUR]],
  upload: [[byUser, 20, HOUR]],
  jdParse: [[byUser, 60, HOUR]],
  smtpTest: [[byUser, 10, HOUR]],
  message: [[byUser, 30, HOUR]],
  export: [[byUser, 60, HOUR]],
  dataCopy: [[byUser, 5, HOUR]],
  password: [[byUser, 5, 15 * MINUTE]],
  emailLink: [[byEmail, 3, HOUR], [byIp, 20, HOUR]],
};

/**
 * @param {keyof typeof LIMITS} name
 * @param {{ onlyStatus?: number }} [options] count only requests that end with this status. They are counted
 *   on the way in and given back afterwards, so parallel requests cannot slip past the limit.
 */
export function rateLimit(name, { onlyStatus } = {}) {
  return (req, res, next) => {
    const used = [];
    let wait = 0;
    for (const [keyOf, max, seconds] of LIMITS[name]) {
      const id = keyOf(req);
      if (!id) continue;
      const key = `${name}|${id}`;
      used.push(key);
      wait = Math.max(wait, hit(key, max, seconds));
    }
    if (wait > 0) {
      res.set('Retry-After', String(wait));
      const minutes = Math.ceil(wait / 60);
      throw new AppError('RATE_LIMITED', `Too many tries. Wait ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} and try again.`, {
        details: { retryAfterSeconds: wait },
      });
    }
    if (onlyStatus) res.on('finish', () => { if (res.statusCode !== onlyStatus) used.forEach(undo); });
    next();
  };
}
