import * as service from './service.js';

export async function list(req, res) { res.json(await service.list(req.ctx, req.valid.query)); }
export async function listAll(req, res) { res.json(await service.listAll(req.ctx, req.valid.query)); }
