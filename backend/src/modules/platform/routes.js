import { Router } from 'express';
import { ROLES } from '#src/constants/index.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

const owner = () => Router().use(requireRole(ROLES.PLATFORM_OWNER));
export const platformActivityRoutes = owner().get('/', validate(schemas.activity), controller.activity);
export const platformCampaignRoutes = owner().get('/', validate(schemas.campaigns), controller.campaigns).get('/:id/applications', validate(schemas.applications), controller.applications);
/** A POST, although it only reads: every look needs a reason and leaves a line in the log (PO-02.2). */
export const platformApplicationRoutes = owner().post('/:id/view', validate(schemas.view), controller.view);
