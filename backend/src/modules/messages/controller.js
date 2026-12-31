import * as service from './service.js';

export async function send(req, res) { res.status(202).json(await service.send(req.ctx, req.valid.body)); }
