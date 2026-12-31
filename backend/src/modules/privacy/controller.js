import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { clearSessionCookie } from '#src/lib/session-cookie.js';
import * as service from './service.js';

export async function consents(req, res) { res.json(await service.consents(req.ctx)); }
export async function withdraw(req, res) { await service.withdraw(req.ctx, req.valid.params.id); res.status(204).end(); }

export async function dataCopy(req, res) {
  const { name, zip } = await service.dataCopy(req.ctx);
  res.attachment(name).type('application/zip').set('Cache-Control', 'private, no-store');
  await pipeline(Readable.from(zip), res);
}

export async function deleteAccount(req, res) {
  const result = await service.deleteAccount(req.ctx, req.valid.body);
  clearSessionCookie(res);
  res.status(202).json(result);
}
