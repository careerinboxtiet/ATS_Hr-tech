import { receiveBulk } from '#src/lib/upload.js';
import * as service from './service.js';

export async function upload(req, res) { res.status(202).json(await service.upload(req.ctx, req.valid.params.id, (options) => receiveBulk(req, options))); }
export async function list(req, res) { res.json(await service.list(req.ctx, req.valid.params.id)); }
export async function get(req, res) { res.json(await service.get(req.ctx, req.valid.params.id, req.valid.query)); }
export async function attention(req, res) { res.json(await service.attention(req.ctx, req.valid.params.id, req.valid.query)); }
export async function getItem(req, res) { res.json(await service.getItem(req.ctx, req.valid.params.id)); }
export async function resolve(req, res) { res.json(await service.resolve(req.ctx, req.valid.params.id, req.valid.body)); }
export async function correct(req, res) { res.json(await service.correct(req.ctx, req.valid.params.id, req.valid.body)); }

export async function file(req, res) {
  const { path, name, mimeType } = await service.file(req.ctx, req.valid.params.id);
  // Always a download, never a page of this site, whatever is in the file.
  res.attachment(name).type(mimeType).set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' }).sendFile(path, { dotfiles: 'allow', cacheControl: false });
}
