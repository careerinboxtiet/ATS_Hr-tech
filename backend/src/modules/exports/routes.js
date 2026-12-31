import { Router } from 'express';
import { STAFF_ROLES } from '#src/constants/index.js';
import { rateLimit } from '#src/middleware/rate-limit.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

export const exportRoutes = Router({ mergeParams: true }).use(requireRole(...STAFF_ROLES)).get('/', rateLimit('export'), validate(schemas.ranked), controller.ranked);
