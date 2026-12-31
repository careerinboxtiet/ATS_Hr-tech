import * as scoring from '#src/modules/scoring/service.js';
import * as service from './service.js';

export async function list(req, res) { res.json(await service.list(req.ctx, req.valid.query)); }
export async function create(req, res) { res.status(201).json(await service.create(req.ctx, req.valid.body)); }
export async function get(req, res) { res.json(await service.get(req.ctx, req.valid.params.id)); }
export async function update(req, res) { res.json(await service.update(req.ctx, req.valid.params.id, req.valid.body)); }
export async function publish(req, res) { res.json(await service.publish(req.ctx, req.valid.params.id)); }
export async function close(req, res) { res.json(await service.close(req.ctx, req.valid.params.id)); }
export async function pin(req, res) { await service.pin(req.ctx, req.valid.params.id); res.status(204).end(); }
export async function unpin(req, res) { await service.unpin(req.ctx, req.valid.params.id); res.status(204).end(); }
export async function setMembers(req, res) { res.json(await service.setMembers(req.ctx, req.valid.params.id, req.valid.body)); }
export async function setOwner(req, res) { res.json(await service.setOwner(req.ctx, req.valid.params.id, req.valid.body)); }
export async function parseJd(req, res) { res.json(await service.parseJd(req.ctx, req.valid.body)); }
export async function rescore(req, res) { res.status(202).json(await scoring.rescoreCampaign(req.ctx, req.valid.params.id)); }
