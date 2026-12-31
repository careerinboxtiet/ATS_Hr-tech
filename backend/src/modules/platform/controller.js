import * as service from './service.js';

export async function activity(req, res) { res.json(await service.activity(req.ctx, req.valid.query)); }
export async function campaigns(req, res) { res.json(await service.campaigns(req.ctx, req.valid.query)); }
export async function applications(req, res) { res.json(await service.applications(req.ctx, req.valid.params.id, req.valid.query)); }
export async function view(req, res) { res.json(await service.view(req.ctx, req.valid.params.id, req.valid.body)); }
