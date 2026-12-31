import { AppError, notFound } from '#src/lib/app-error.js';

export const unknownRoute = () => { throw notFound(); };

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  let known = err instanceof AppError ? err : null;
  // Malformed JSON, oversized bodies and bad URL encoding are the client's mistake, reported by Express.
  if (!known && err.expose && err.status < 500) known = new AppError('VALIDATION_FAILED', "We couldn't read this request.");
  if (!known) {
    req.log.error({ err }, 'unhandled error');
    known = new AppError('INTERNAL', 'Something went wrong on our side. Try again.');
  }
  const { code, message, fields, details, status } = known;
  res.status(status).json({ error: { code, message, fields, details, requestId: req.id } });
}
