import { Router } from 'express';
import { STAFF_ROLES } from '#src/constants/index.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

const staff = () => Router({ mergeParams: true }).use(requireRole(...STAFF_ROLES));
export const stageRoutes = staff().post('/', validate(schemas.one), controller.move);
export const bulkStageRoutes = staff().post('/', validate(schemas.many), controller.moveMany);
