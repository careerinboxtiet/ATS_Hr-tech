import { readSessionToken } from '#src/lib/session-cookie.js';
import { resolveSession } from '#src/modules/auth/service.js';

/** Sets req.ctx. The company always comes from the session, never from the request. */
export async function loadSession(req, res, next) {
  const token = readSessionToken(req);
  const session = token ? await resolveSession(token) : null;
  req.sessionToken = session ? token : null;
  req.ctx = {
    requestId: req.id,
    ip: req.ip,
    userAgent: req.get('user-agent')?.slice(0, 300) ?? null,
    userId: session?.userId ?? null,
    role: session?.role ?? null,
    companyId: session?.companyId ?? null,
    emailVerified: session?.emailVerified ?? false,
    sessionId: session?.sessionId ?? null,
  };
  next();
}
