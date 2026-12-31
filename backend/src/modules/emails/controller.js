import * as service from './service.js';

export async function resend(req, res) { await service.resend(req.ctx, req.valid.params.id); res.status(202).json({ ok: true }); }
export async function sendNotices(req, res) { res.status(202).json(await service.sendNotices(req.ctx)); }
