import * as service from './service.js';

export async function list(req, res) { res.json(await service.list(req.ctx)); }
export async function get(req, res) { res.json(await service.get(req.ctx, req.valid.params.key)); }
export async function update(req, res) { res.json(await service.update(req.ctx, req.valid.params.key, req.valid.body)); }
export async function reset(req, res) { await service.reset(req.ctx, req.valid.params.key); res.status(204).end(); }
