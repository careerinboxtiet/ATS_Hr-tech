import { Router } from 'express';
import { STAFF_ROLES } from '#src/constants/index.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

export const applicationEmailRoutes = Router({ mergeParams: true })
  .use(requireRole(...STAFF_ROLES))
  .post('/', validate(schemas.send), controller.send)
  .post('/preview', validate(schemas.preview), controller.preview);
