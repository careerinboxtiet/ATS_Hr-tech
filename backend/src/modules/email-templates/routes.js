import { Router } from 'express';
import { ROLES } from '#src/constants/index.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

export const emailTemplateRoutes = Router()
  .use(requireRole(ROLES.SUPERADMIN))
  .get('/', controller.list)
  .get('/:key', validate(schemas.get), controller.get)
  .patch('/:key', validate(schemas.update), controller.update)
  .delete('/:key', validate(schemas.get), controller.reset);
