import { Router } from 'express';
import { ROLES } from '#src/constants/index.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

export const auditRoutes = Router().use(requireRole(ROLES.SUPERADMIN)).get('/', validate(schemas.list), controller.list);
export const platformAuditRoutes = Router().use(requireRole(ROLES.PLATFORM_OWNER)).get('/', validate(schemas.listAll), controller.listAll);
