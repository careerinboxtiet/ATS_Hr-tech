import { Router } from 'express';
import { ROLES } from '#src/constants/index.js';
import { rateLimit } from '#src/middleware/rate-limit.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

export const settingsRoutes = Router()
  .use(requireRole(ROLES.SUPERADMIN))
  .get('/', controller.get)
  .get('/retention-preview', validate(schemas.retentionPreview), controller.retentionPreview)
  .patch('/', validate(schemas.update), controller.update)
  .post('/smtp/test', rateLimit('smtpTest'), validate(schemas.testSmtp), controller.testSmtp);
