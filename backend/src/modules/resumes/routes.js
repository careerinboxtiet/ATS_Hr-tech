import { Router } from 'express';
import { ROLES } from '#src/constants/index.js';
import { rateLimit } from '#src/middleware/rate-limit.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

export const resumeRoutes = Router()
  .use(requireRole(ROLES.CANDIDATE))
  .get('/', controller.get)
  .post('/', rateLimit('upload'), controller.upload)
  .patch('/fields', validate(schemas.update), controller.update)
  .post('/confirm', controller.confirm);
