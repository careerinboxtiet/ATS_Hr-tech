import * as service from './service.js';

export async function list(req, res) {
  res.json(await service.list(req.ctx, req.valid.query));
}

export async function invite(req, res) {
  res.status(201).json(await service.invite(req.ctx, req.valid.body));
}

export async function inviteAgain(req, res) {
  await service.inviteAgain(req.ctx, req.valid.params.id);
  res.status(202).json({ ok: true });
}

export async function update(req, res) {
  res.json(await service.update(req.ctx, req.valid.params.id, req.valid.body));
}
