import { Router } from 'express';
import { STAFF_ROLES } from '#src/constants/index.js';
import { rateLimit } from '#src/middleware/rate-limit.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

const staff = () => Router({ mergeParams: true }).use(requireRole(...STAFF_ROLES));

export const campaignUploadRoutes = staff()
  .get('/', validate(schemas.byId), controller.list)
  .post('/', rateLimit('upload'), validate(schemas.byId), controller.upload);
export const attentionRoutes = staff().get('/', validate(schemas.attention), controller.attention);
export const bulkUploadRoutes = staff().get('/:id', validate(schemas.get), controller.get);
export const bulkItemRoutes = staff()
  .get('/:id', validate(schemas.byId), controller.getItem)
  .get('/:id/file', validate(schemas.byId), controller.file)
  .post('/:id/resolve', validate(schemas.resolve), controller.resolve);
export const correctionRoutes = staff().patch('/', validate(schemas.correct), controller.correct);
