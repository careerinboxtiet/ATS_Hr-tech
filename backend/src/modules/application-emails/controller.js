import * as service from './service.js';

export async function send(req, res) { res.status(202).json(await service.compose(req.ctx, req.valid.params.id, req.valid.body)); }

export async function preview(req, res) {
  res.json(await service.preview(req.ctx, req.valid.params.id, req.valid.body));
}
