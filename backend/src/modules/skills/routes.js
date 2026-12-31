import { Router } from 'express';
import { ROLES, STAFF_ROLES } from '#src/constants/index.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

export const skillRoutes = Router()
  .use(requireRole(...STAFF_ROLES))
  .get('/', validate(schemas.list), controller.list)
  .post('/', validate(schemas.add), controller.add)
  .patch('/:id', requireRole(ROLES.SUPERADMIN), validate(schemas.update), controller.update)
  .get('/:id/usage', requireRole(ROLES.SUPERADMIN), validate(schemas.usage), controller.usage)
  .post('/:id/merge', requireRole(ROLES.SUPERADMIN), validate(schemas.merge), controller.merge);

/** The same skills code for the list every company uses. The Platform Owner has no company, and that is what makes it the shared one. */
export const sharedSkillRoutes = Router()
  .use(requireRole(ROLES.PLATFORM_OWNER))
  .get('/', validate(schemas.list), controller.list)
  .post('/', validate(schemas.add), controller.add)
  .patch('/:id', validate(schemas.updateShared), controller.update)
  .get('/:id/usage', validate(schemas.usage), controller.usage)
  .post('/:id/merge', validate(schemas.merge), controller.merge);

export const unknownTermRoutes = Router()
  .use(requireRole(ROLES.PLATFORM_OWNER))
  .get('/', validate(schemas.listTerms), controller.listTerms)
  .post('/:id/resolve', validate(schemas.resolveTerm), controller.resolveTerm);
