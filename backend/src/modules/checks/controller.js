import * as service from './service.js';

export async function create(req, res) {
  res.status(202).json(await service.create(req.ctx, req.valid.body));
}

export async function get(req, res) {
  res.json(await service.get(req.ctx, req.valid.params.id));
}
