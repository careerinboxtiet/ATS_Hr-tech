import * as service from './service.js';

export async function list(req, res) {
  res.json(await service.list(req.ctx, req.valid.query));
}

export async function create(req, res) {
  res.status(201).json(await service.create(req.ctx, req.valid.body));
}

export async function update(req, res) {
  res.json(await service.update(req.ctx, req.valid.params.id, req.valid.body));
}
