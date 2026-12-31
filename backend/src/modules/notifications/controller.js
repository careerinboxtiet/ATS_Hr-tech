import * as service from './service.js';

export async function list(req, res) { res.json(await service.list(req.ctx, req.valid.query)); }
export async function markRead(req, res) { await service.markRead(req.ctx, req.valid.body); res.status(204).end(); }
