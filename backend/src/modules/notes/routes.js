import { Router } from 'express';
import { STAFF_ROLES } from '#src/constants/index.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

export const applicationNoteRoutes = Router({ mergeParams: true })
  .use(requireRole(...STAFF_ROLES))
  .get('/', validate(schemas.list), controller.list)
  .post('/', validate(schemas.add), controller.add);

export const noteRoutes = Router()
  .use(requireRole(...STAFF_ROLES))
  .patch('/:id', validate(schemas.update), controller.update);
