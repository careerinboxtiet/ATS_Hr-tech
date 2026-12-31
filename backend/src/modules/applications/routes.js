import { Router } from 'express';
import { ROLES, STAFF_ROLES } from '#src/constants/index.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

export const campaignApplicationRoutes = Router({ mergeParams: true })
  .use(requireRole(...STAFF_ROLES))
  .get('/', validate(schemas.list), controller.list);

const everyone = () => Router().use(requireRole(ROLES.SUPERADMIN));
export const candidateRoutes = everyone().get('/', validate(schemas.listAll), controller.listAll);
export const topCandidateRoutes = everyone().get('/', validate(schemas.listTop), controller.listTop);

export const applicationRoutes = Router()
  .use(requireRole(...STAFF_ROLES))
  .get('/:id', validate(schemas.get), controller.get)
  .get('/:id/resume', validate(schemas.file), controller.file)
  .get('/:id/resume/positions', validate(schemas.get), controller.positions)
  .get('/:id/history', validate(schemas.get), controller.history);
