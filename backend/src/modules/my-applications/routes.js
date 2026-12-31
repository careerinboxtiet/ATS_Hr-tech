import { Router } from 'express';
import { ROLES } from '#src/constants/index.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

export const myApplicationRoutes = Router()
  .use(requireRole(ROLES.CANDIDATE))
  .get('/', validate(schemas.list), controller.list)
  .post('/', validate(schemas.apply), controller.apply)
  .get('/:id', validate(schemas.get), controller.get)
  .post('/:id/withdraw', validate(schemas.withdraw), controller.withdraw);
