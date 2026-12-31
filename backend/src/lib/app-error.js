import { ERROR_STATUS } from '#src/constants/index.js';

/** An expected failure. `message` is shown to users, so keep it plain. */
export class AppError extends Error {
  constructor(code, message, { fields, details } = {}) {
    super(message);
    this.code = code;
    this.status = ERROR_STATUS[code];
    this.fields = fields;
    this.details = details;
  }
}

export const notFound = () =>
  new AppError('NOT_FOUND', "We can't find this page, or you don't have access to it.");

export const invalidFields = (fields) =>
  new AppError('VALIDATION_FAILED', 'Please check the highlighted fields.', { fields });

export const isUniqueViolation = (err, constraint) => err.code === '23505' && err.constraint === constraint;
