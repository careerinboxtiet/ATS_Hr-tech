import * as service from './service.js';

export async function api(req, res) {
  const ok = await service.checkApi();
  res.status(ok ? 200 : 503).json({ db: ok ? 'ok' : 'down', queue: ok ? 'ok' : 'down' });
}

export async function worker(req, res) {
  const ok = await service.checkWorker();
  res.status(ok ? 200 : 503).json({ worker: ok ? 'ok' : 'down' });
}
