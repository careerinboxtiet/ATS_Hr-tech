import { Router } from 'express';
import { requireRole } from '#src/middleware/require-role.js';
import * as controller from './controller.js';

export const eventRoutes = Router().get('/', requireRole(), controller.stream);
