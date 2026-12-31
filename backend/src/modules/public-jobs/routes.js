import { Router } from 'express';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

/** No login. The list holds public open jobs only; the page also opens link-only and closed ones for people who have the link. */
export const publicJobRoutes = Router()
  .get('/', validate(schemas.list), controller.list)
  .get('/:slug', validate(schemas.get), controller.get);
