import { Router } from 'express';
import { ROLES } from '#src/constants/index.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

export const userRoutes = Router()
  .use(requireRole(ROLES.SUPERADMIN))
  .get('/', validate(schemas.list), controller.list)
  .post('/', validate(schemas.invite), controller.invite)
  .post('/:id/invite', validate(schemas.inviteAgain), controller.inviteAgain)
  .patch('/:id', validate(schemas.update), controller.update);
