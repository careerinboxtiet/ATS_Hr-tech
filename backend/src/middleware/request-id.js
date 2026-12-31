import { randomUUID } from 'node:crypto';

export function requestId(req, res, next) {
  const given = req.get('x-request-id');
  req.id = /^[\w-]{8,64}$/.test(given ?? '') ? given : randomUUID();
  res.set('X-Request-Id', req.id);
  next();
}
