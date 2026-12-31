import { Router } from 'express';
import { ROLES, STAFF_ROLES } from '#src/constants/index.js';
import { rateLimit } from '#src/middleware/rate-limit.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

const leads = requireRole(ROLES.SUPERADMIN, ROLES.HEAD_HR);

export const campaignRoutes = Router()
  .use(requireRole(...STAFF_ROLES))
  .get('/', validate(schemas.list), controller.list)
  .post('/', validate(schemas.create), controller.create)
  .get('/:id', validate(schemas.get), controller.get)
  .patch('/:id', validate(schemas.update), controller.update)
  .post('/:id/publish', validate(schemas.get), controller.publish)
  .post('/:id/close', validate(schemas.get), controller.close)
  .post('/:id/rescore', validate(schemas.get), controller.rescore)
  .put('/:id/pin', validate(schemas.get), controller.pin)
  .delete('/:id/pin', validate(schemas.get), controller.unpin)
  .put('/:id/members', leads, validate(schemas.setMembers), controller.setMembers)
  .put('/:id/owner', leads, validate(schemas.setOwner), controller.setOwner);

export const jdRoutes = Router()
  .use(requireRole(...STAFF_ROLES))
  .post('/parse', rateLimit('jdParse'), validate(schemas.parseJd), controller.parseJd);
