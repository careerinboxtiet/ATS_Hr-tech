import * as service from './service.js';

export async function get(req, res) {
  const { view, ...range } = req.valid.query;
  res.json(await (view === 'company' ? service.company(req.ctx, range) : service.mine(req.ctx)));
}
export async function team(req, res) { res.json(await service.team(req.ctx)); }
export async function search(req, res) { res.json(await service.search(req.ctx, req.valid.query)); }
