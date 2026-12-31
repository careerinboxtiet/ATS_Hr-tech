import * as service from './service.js';

export async function list(req, res) { res.json(await service.list(req.ctx, req.valid.params.id)); }
export async function add(req, res) { res.status(201).json(await service.add(req.ctx, req.valid.params.id, req.valid.body)); }
export async function update(req, res) { res.json(await service.update(req.ctx, req.valid.params.id, req.valid.body)); }
