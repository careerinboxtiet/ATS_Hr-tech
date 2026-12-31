import { csrfToken } from '#src/lib/crypto.js';
import * as service from './service.js';

export async function get(req, res) {
  res.json({ ...(await service.getMe(req.ctx)), csrfToken: csrfToken(req.sessionToken) });
}

export async function update(req, res) {
  res.json({ ...(await service.updateMe(req.ctx, req.valid.body)), csrfToken: csrfToken(req.sessionToken) });
}
