import { Router } from 'express';
import { rateLimit } from '#src/middleware/rate-limit.js';
import { requireRole } from '#src/middleware/require-role.js';
import { validate } from '#src/middleware/validate.js';
import * as controller from './controller.js';
import * as schemas from './schemas.js';

// Validation runs before the named limits, so a typo in a form does not use up a try.
export const authRoutes = Router()
  .post('/signup', validate(schemas.signup), rateLimit('signup'), controller.signup)
  .post('/resend-verification', validate(schemas.emailOnly), rateLimit('emailLink'), controller.resendVerification)
  .post('/verify-email', validate(schemas.verifyEmail), controller.verifyEmail)
  .post('/login', validate(schemas.login), rateLimit('login', { onlyStatus: 401 }), controller.login)
  .post('/logout', requireRole(), controller.logout)
  .post('/forgot-password', validate(schemas.emailOnly), rateLimit('emailLink'), controller.forgotPassword)
  .post('/reset-password', validate(schemas.resetPassword), controller.resetPassword)
  .get('/invite', validate(schemas.readInvite), controller.readInvite)
  .post('/accept-invite', validate(schemas.acceptInvite), controller.acceptInvite);
