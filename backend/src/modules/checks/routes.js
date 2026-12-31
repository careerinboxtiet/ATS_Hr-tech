import { Router } from 'express';
import { ROLES } from '#src/constants/index.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

export const checkRoutes = Router()
  .use(requireRole(ROLES.CANDIDATE))
  .post('/', validate(schemas.create), controller.create)
  .get('/:id', validate(schemas.get), controller.get);
