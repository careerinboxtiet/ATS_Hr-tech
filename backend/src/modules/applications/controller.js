import * as service from './service.js';

export async function list(req, res) { res.json(await service.list(req.ctx, req.valid.params.id, req.valid.query)); }
export async function listAll(req, res) { res.json(await service.listAll(req.ctx, req.valid.query)); }
export async function listTop(req, res) { res.json(await service.listTop(req.ctx, req.valid.query)); }
export async function get(req, res) { res.json(await service.get(req.ctx, req.valid.params.id)); }
export async function positions(req, res) { res.json(await service.positions(req.ctx, req.valid.params.id)); }
export async function history(req, res) { res.json(await service.history(req.ctx, req.valid.params.id)); }

export async function file(req, res) {
  const { path, name, mimeType } = await service.file(req.ctx, req.valid.params.id, req.valid.query);
  // Always a download, never a page of this site, whatever is in the file.
  res.attachment(name).type(mimeType).set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' }).sendFile(path, { dotfiles: 'allow', cacheControl: false });
}
