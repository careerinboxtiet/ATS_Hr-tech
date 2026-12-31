import { Router } from 'express';
import { STAFF_ROLES } from '#src/constants/index.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

export const taskRoutes = Router()
  .use(requireRole(...STAFF_ROLES))
  .get('/', validate(schemas.list), controller.list)
  .post('/', validate(schemas.create), controller.create)
  .patch('/:id', validate(schemas.update), controller.update);
