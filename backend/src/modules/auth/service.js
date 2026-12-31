import { randomUUID } from 'node:crypto';
import { config } from '#src/config/index.js';
import { ROLES } from '#src/constants/index.js';
import { withTenant } from '#src/db/tenant.js';
import { AppError, invalidFields } from '#src/lib/app-error.js';
import { hashToken, newToken } from '#src/lib/crypto.js';
import { hashPassword, verifyPassword } from '#src/lib/password.js';
import * as audit from '#src/modules/audit/service.js';
import * as emails from '#src/modules/emails/service.js';
import * as events from '#src/modules/events/service.js';
import * as repository from './repository.js';

const HOUR = 3600;
const DAY = 24 * HOUR;
const TOUCH_EVERY_MS = 5 * 60 * 1000;

/** Session lifetimes (04 §6). Staff see other people's data, so theirs are shorter. */
const sessionLife = (role) =>
  role === ROLES.CANDIDATE ? { idle: 7 * DAY, max: 30 * DAY } : { idle: 12 * HOUR, max: 7 * DAY };

const LINKS = {
  verify_email: { path: '/verify-email', ttlSeconds: DAY },
  reset_password: { path: '/reset-password', ttlSeconds: HOUR },
  invite: { path: '/accept-invite', ttlSeconds: 7 * DAY },
};

const TOKEN_PROBLEM = {
  used: 'This link has already been used.',
  expired: { default: 'This link has expired. Ask for a new one.', invite: 'This invite has expired. Ask your admin for a new one.' },
  invalid: 'This link is not valid. Check that you copied all of it.',
};

const wrongLogin = () => new AppError('NOT_LOGGED_IN', 'Email or password is incorrect.');

function requireOk(result, purpose) {
  const state = result?.state ?? 'invalid';
  if (state === 'ok') return result;
  const text = TOKEN_PROBLEM[state];
  throw new AppError('TOKEN_INVALID', text[purpose] ?? text.default ?? text, { details: { purpose, state } });
}

/** Creates a single-use link. Only the token's hash is stored. */
export async function createLink(trx, userId, purpose) {
  const token = newToken();
  const { path, ttlSeconds } = LINKS[purpose];
  await repository.issueToken(trx, { userId, purpose, tokenHash: hashToken(token), ttlSeconds });
  return `${config.APP_URL}${path}?token=${token}`;
}

export async function sendInvite(trx, ctx, { userId, email, companyName, role }) {
  const link = await createLink(trx, userId, 'invite');
  await emails.queuePlatformEmail(trx, ctx, { to: email, templateKey: 'invite', values: { link, companyName, role } });
}

/** Every device is logged out at once, open pages included (SA-03.2). */
export async function revokeAllSessions(trx, userId) {
  await repository.revokeSessions(trx, userId);
  await events.publish(trx, [{ type: 'session.revoked', id: userId, userIds: [userId] }]);
}

async function sendVerification(trx, ctx, userId, email) {
  const link = await createLink(trx, userId, 'verify_email');
  await emails.queuePlatformEmail(trx, ctx, { to: email, templateKey: 'verify_email', values: { link } });
}

/** Starts a session and returns what the controller needs: the new context and the cookie. */
async function startSession(trx, ctx, login) {
  const token = newToken();
  const { idle, max } = sessionLife(login.role);
  const sessionId = await repository.createSession(trx, {
    userId: login.user_id, tokenHash: hashToken(token), idleSeconds: idle, maxSeconds: max,
    ip: ctx.ip, userAgent: ctx.userAgent, passwordHash: login.password_hash,
  });
  // The password was changed while this login was being checked.
  if (!sessionId) throw wrongLogin();
  return {
    token,
    maxAgeSeconds: max,
    ctx: { ...ctx, sessionId, userId: login.user_id, role: login.role, companyId: login.company_id, emailVerified: login.verified },
  };
}

/** Logs in the owner of a link that was just used. */
async function startSessionFor(trx, ctx, token) {
  const session = await startSession(trx, ctx, token);
  const found = await repository.lookupSession(trx, hashToken(session.token));
  if (!found) throw new AppError('NOT_LOGGED_IN', 'Please log in to continue.');
  Object.assign(session.ctx, { role: found.role, companyId: found.company_id, emailVerified: found.verified });
  return session;
}

/** The answer never says whether the email has an account. Its owner is told by email instead. */
export async function signup(ctx, { email, password, fullName }) {
  const passwordHash = await hashPassword(password);
  await withTenant(ctx, async (trx) => {
    const id = randomUUID();
    if (await repository.signupCandidate(trx, { id, email, fullName, passwordHash })) {
      return sendVerification(trx, ctx, id, email);
    }
    return emails.queuePlatformEmail(trx, ctx, {
      to: email, templateKey: 'account_exists', values: { link: `${config.APP_URL}/login` },
    });
  });
}

export const resendVerification = (ctx, { email }) =>
  withTenant(ctx, async (trx) => {
    const login = await repository.findLogin(trx, email);
    if (login?.user_status === 'active' && login.role === ROLES.CANDIDATE && !login.verified) {
      await sendVerification(trx, ctx, login.user_id, email);
    }
  });

export const forgotPassword = (ctx, { email }) =>
  withTenant(ctx, async (trx) => {
    const login = await repository.findLogin(trx, email);
    if (login?.user_status !== 'active' || !login.password_hash) return;
    const link = await createLink(trx, login.user_id, 'reset_password');
    await emails.queuePlatformEmail(trx, ctx, { to: email, templateKey: 'reset_password', values: { link } });
  });

export async function login(ctx, { email, password }) {
  const found = await withTenant(ctx, (trx) => repository.findLogin(trx, email));
  const passwordOk = await verifyPassword(found?.password_hash, password);
  if (!passwordOk || found.user_status !== 'active') throw wrongLogin();
  if (found.member_status && found.member_status !== 'active') throw wrongLogin();
  if (found.company_status === 'suspended') {
    throw new AppError('COMPANY_SUSPENDED', "Your company's account is paused. Contact your administrator.");
  }
  const session = await withTenant(ctx, (trx) => startSession(trx, ctx, found));
  await withTenant(session.ctx, (trx) =>
    audit.record(trx, session.ctx, { action: 'auth.login', entityType: 'user', entityId: found.user_id }));
  return session;
}

/**
 * Anyone can sign up with someone else's address and wait for its owner to click the link. So the link alone is not enough:
 * the account opens for the person who also knows its password. The owner of the address can always set a new one instead.
 */
export async function verifyEmail(ctx, { token, password }) {
  const tokenHash = hashToken(token);
  const found = requireOk(await withTenant(ctx, (trx) => repository.readTokenPassword(trx, tokenHash, 'verify_email')), 'verify_email');
  if (!await verifyPassword(found.password_hash, password)) throw invalidFields({ password: 'This is not the password this account was made with.' });
  return withTenant(ctx, async (trx) => startSessionFor(trx, ctx, requireOk(await repository.verifyEmail(trx, tokenHash), 'verify_email')));
}

export async function resetPassword(ctx, { token, password }) {
  const passwordHash = await hashPassword(password);
  await withTenant(ctx, async (trx) => {
    const { user_id: userId } = requireOk(await repository.resetPassword(trx, hashToken(token), passwordHash), 'reset_password');
    await audit.record(trx, { ...ctx, userId, role: 'token_holder' }, { action: 'auth.password_reset', entityType: 'user', entityId: userId });
  });
}

export const readInvite = (ctx, { token }) =>
  withTenant(ctx, async (trx) => {
    const invite = requireOk(await repository.readInvite(trx, hashToken(token)), 'invite');
    return { companyName: invite.company_name, role: invite.role, fullName: invite.full_name };
  });

export async function acceptInvite(ctx, { token, password, fullName }) {
  const passwordHash = await hashPassword(password);
  return withTenant(ctx, async (trx) =>
    startSessionFor(trx, ctx, requireOk(await repository.acceptInvite(trx, hashToken(token), passwordHash, fullName), 'invite')));
}

/** Called on every request. Extends the idle time at most once per 5 minutes. */
export const resolveSession = (token) =>
  withTenant({}, async (trx) => {
    const found = await repository.lookupSession(trx, hashToken(token));
    if (!found) return null;
    if (Date.now() - found.last_seen_at.getTime() > TOUCH_EVERY_MS) {
      await repository.touchSession(trx, found.session_id, sessionLife(found.role).idle);
    }
    return {
      sessionId: found.session_id, userId: found.user_id, role: found.role,
      companyId: found.company_id, emailVerified: found.verified,
    };
  });

export const logout = (ctx) =>
  withTenant(ctx, async (trx) => {
    await repository.revokeSession(trx, ctx.sessionId);
    await audit.record(trx, ctx, { action: 'auth.logout', entityType: 'user', entityId: ctx.userId });
  });

/** Before something that cannot be undone, the person enters their password again. */
export async function requirePassword(ctx, password) {
  const login = await withTenant(ctx, async (trx) => repository.findLogin(trx, await repository.emailOf(trx, ctx.userId)));
  if (!await verifyPassword(login?.password_hash, password)) throw invalidFields({ password: 'This is not your password.' });
}
