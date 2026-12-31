import { Router } from 'express';
import * as controller from './controller.js';

export const healthRoutes = Router().get('/', controller.api).get('/worker', controller.worker);
