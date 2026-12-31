import * as service from './service.js';

export async function list(req, res) { res.json(await service.list(req.ctx, req.valid.query)); }
export async function get(req, res) { res.json(await service.get(req.ctx, req.valid.params.id)); }
export async function apply(req, res) { res.status(201).json(await service.apply(req.ctx, req.valid.body)); }
export async function withdraw(req, res) { res.json(await service.withdraw(req.ctx, req.valid.params.id)); }
