import { Router } from 'express';
import { ROLES } from '#src/constants/index.js';
import { rateLimit } from '#src/middleware/rate-limit.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

const mine = () => Router().use(requireRole(ROLES.CANDIDATE));
export const consentRoutes = mine().get('/', controller.consents).post('/:id/withdraw', validate(schemas.withdraw), controller.withdraw);
export const dataExportRoutes = mine().get('/', rateLimit('dataCopy'), controller.dataCopy);
export const deletionRoutes = mine().post('/', rateLimit('password'), validate(schemas.deleteAccount), controller.deleteAccount);
