import * as service from './service.js';

export async function list(req, res) {
  res.json(await service.list(req.ctx, req.valid.query));
}

export async function update(req, res) { res.json(await service.update(req.ctx, req.valid.params.id, req.valid.body)); }
export async function usage(req, res) { res.json(await service.usage(req.ctx, req.valid.params.id)); }
export async function merge(req, res) { res.json(await service.merge(req.ctx, req.valid.params.id, req.valid.body)); }

export async function add(req, res) {
  res.status(201).json(await service.add(req.ctx, req.valid.body));
}

export async function listTerms(req, res) { res.json(await service.listTerms(req.ctx, req.valid.query)); }
export async function resolveTerm(req, res) { res.json(await service.resolveTerm(req.ctx, req.valid.params.id, req.valid.body)); }
