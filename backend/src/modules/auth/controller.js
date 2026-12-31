import { setTimeout as wait } from 'node:timers/promises';
import { csrfToken } from '#src/lib/crypto.js';
import { clearSessionCookie, setSessionCookie } from '#src/lib/session-cookie.js';
import { getMe } from '#src/modules/me/service.js';
import * as service from './service.js';

const MIN_ANSWER_MS = 400;

/** Answers after at least 400 ms, so the time taken does not show whether an account exists. */
async function steady(work) {
  const [result] = await Promise.allSettled([work, wait(MIN_ANSWER_MS)]);
  if (result.status === 'rejected') throw result.reason;
  return result.value;
}

async function sendMe(res, session) {
  setSessionCookie(res, session);
  res.json({ ...(await getMe(session.ctx)), csrfToken: csrfToken(session.token) });
}

const accepted = (action) => async (req, res) => {
  await steady(action(req.ctx, req.valid.body));
  res.status(202).json({ ok: true });
};

export const signup = accepted(service.signup);
export const resendVerification = accepted(service.resendVerification);
export const forgotPassword = accepted(service.forgotPassword);

export const login = async (req, res) => sendMe(res, await steady(service.login(req.ctx, req.valid.body)));
export const verifyEmail = async (req, res) => sendMe(res, await service.verifyEmail(req.ctx, req.valid.body));
export const acceptInvite = async (req, res) => sendMe(res, await service.acceptInvite(req.ctx, req.valid.body));

export async function resetPassword(req, res) {
  await service.resetPassword(req.ctx, req.valid.body);
  res.status(204).end();
}

export async function readInvite(req, res) {
  res.json(await service.readInvite(req.ctx, req.valid.query));
}

export async function logout(req, res) {
  await service.logout(req.ctx);
  clearSessionCookie(res);
  res.status(204).end();
}
