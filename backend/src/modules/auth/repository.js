/** Credentials, sessions and tokens are only reachable through the auth.* database functions (05 §11.4). */
const one = async (trx, sql, bindings) => (await trx.raw(sql, bindings)).rows[0] ?? null;

export const findLogin = (trx, email) => one(trx, 'select * from auth.find_login(?)', [email]);

export const lookupSession = (trx, tokenHash) => one(trx, 'select * from auth.session_lookup(?)', [tokenHash]);

/** @returns the id, or null when `passwordHash` is no longer the person's password */
export const createSession = async (trx, { userId, tokenHash, idleSeconds, maxSeconds, ip, userAgent, passwordHash = null }) =>
  (await one(trx, 'select auth.create_session(?, ?, ?, ?, ?, ?, ?) as id',
    [userId, tokenHash, idleSeconds, maxSeconds, ip, userAgent, passwordHash])).id;

export const touchSession = (trx, sessionId, idleSeconds) =>
  trx.raw('select auth.touch_session(?, ?)', [sessionId, idleSeconds]);
export const revokeSession = (trx, sessionId) => trx.raw('select auth.revoke_session(?)', [sessionId]);
export const revokeSessions = (trx, userId) => trx.raw('select auth.revoke_sessions(?)', [userId]);

export const signupCandidate = async (trx, { id, email, fullName, passwordHash }) =>
  (await one(trx, 'select auth.signup_candidate(?, ?, ?, ?) as created', [id, email, fullName, passwordHash])).created;

export const issueToken = (trx, { userId, purpose, tokenHash, ttlSeconds }) =>
  trx.raw('select auth.issue_token(?, ?, ?, ?)', [userId, purpose, tokenHash, ttlSeconds]);

/** What the owner of a link chose as password. The link stays unused. */
export const readTokenPassword = (trx, tokenHash, purpose) => one(trx, 'select * from auth.read_token_password(?, ?)', [tokenHash, purpose]);
export const verifyEmail = (trx, tokenHash) => one(trx, 'select * from auth.verify_email(?)', [tokenHash]);
export const resetPassword = (trx, tokenHash, passwordHash) =>
  one(trx, 'select * from auth.reset_password(?, ?)', [tokenHash, passwordHash]);
export const readInvite = (trx, tokenHash) => one(trx, 'select * from auth.read_invite(?)', [tokenHash]);
export const acceptInvite = (trx, tokenHash, passwordHash, fullName) =>
  one(trx, 'select * from auth.accept_invite(?, ?, ?)', [tokenHash, passwordHash, fullName]);
export const emailOf = (trx, userId) => trx('users').where({ id: userId }).first('email').then((r) => r.email);
