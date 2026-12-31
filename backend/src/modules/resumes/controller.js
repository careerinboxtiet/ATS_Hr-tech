import { RESUME_MAX_BYTES } from '#src/constants/index.js';
import { receiveFile } from '#src/lib/upload.js';
import * as checks from '#src/modules/checks/service.js';
import * as service from './service.js';

export async function upload(req, res) {
  res.status(202).json(await service.upload(req.ctx, await receiveFile(req, { maxBytes: RESUME_MAX_BYTES })));
}

export async function get(req, res) {
  res.json({ ...(await service.getMine(req.ctx)), checksLeftToday: await checks.leftToday(req.ctx) });
}

export async function update(req, res) {
  res.json(await service.updateMine(req.ctx, req.valid.body));
}

export async function confirm(req, res) {
  res.json(await service.confirmMine(req.ctx));
}
