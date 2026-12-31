import { Router } from 'express';
import { ROLES, STAFF_ROLES } from '#src/constants/index.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

export const dashboardRoutes = Router().use(requireRole(...STAFF_ROLES)).get('/', validate(schemas.get), controller.get);
export const searchRoutes = Router().use(requireRole(...STAFF_ROLES)).get('/', validate(schemas.search), controller.search);
export const teamRoutes = Router().use(requireRole(ROLES.SUPERADMIN, ROLES.HEAD_HR)).get('/', controller.team);
