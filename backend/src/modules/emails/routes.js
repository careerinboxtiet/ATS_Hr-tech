import { Router } from 'express';
import { ROLES, STAFF_ROLES } from '#src/constants/index.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

export const emailRoutes = Router()
  .use(requireRole(...STAFF_ROLES))
  .post('/notices', requireRole(ROLES.SUPERADMIN), controller.sendNotices)
  .post('/:id/resend', validate(schemas.resend), controller.resend);
