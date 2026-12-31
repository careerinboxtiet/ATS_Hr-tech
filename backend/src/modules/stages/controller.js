import * as service from './service.js';

export async function move(req, res) { res.json(await service.move(req.ctx, req.valid.params.id, req.valid.body)); }
export async function moveMany(req, res) { res.json(await service.moveMany(req.ctx, req.valid.params.id, req.valid.body)); }
