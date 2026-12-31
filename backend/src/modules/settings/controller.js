import * as service from './service.js';

export async function get(req, res) { res.json(await service.get(req.ctx)); }
export async function update(req, res) { res.json(await service.update(req.ctx, req.valid.body)); }
export async function testSmtp(req, res) { res.json(await service.testSmtp(req.ctx, req.valid.body)); }
export async function retentionPreview(req, res) { res.json(await service.retentionPreview(req.ctx, req.valid.query)); }
