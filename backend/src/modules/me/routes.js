import { Router } from 'express';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

export const meRoutes = Router()
  .get('/', requireRole(), controller.get)
  .patch('/', requireRole(), validate(schemas.updateMe), controller.update);
