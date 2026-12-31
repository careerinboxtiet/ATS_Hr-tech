import * as service from './service.js';

export async function list(req, res) {
  res.json(await service.list(req.valid.query));
}

export async function get(req, res) {
  const job = await service.get(req.valid.params.slug);
  if (job.linkOnly) res.set('X-Robots-Tag', 'noindex');
  res.json(job);
}
