import * as service from './service.js';

export async function ranked(req, res) {
  const { name, bytes } = await service.ranked(req.ctx, req.valid.params.id, req.valid.query);
  res.attachment(name).type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(bytes);
}
