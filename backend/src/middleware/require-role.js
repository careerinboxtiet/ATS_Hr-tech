import { AppError } from '#src/lib/app-error.js';

/** With no roles listed, any logged-in user passes. */
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.ctx.userId) throw new AppError('NOT_LOGGED_IN', 'Please log in to continue.');
  if (roles.length && !roles.includes(req.ctx.role)) {
    throw new AppError('NOT_ALLOWED', "You don't have access to this.");
  }
  next();
};
