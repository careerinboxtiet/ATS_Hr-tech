import { Router } from 'express';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

export const notificationRoutes = Router()
  .use(requireRole())
  .get('/', validate(schemas.list), controller.list)
  .post('/read', validate(schemas.markRead), controller.markRead);
