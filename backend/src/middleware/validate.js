import { AppError, invalidFields } from '#src/lib/app-error.js';

/** PostgreSQL cannot store the null character, and nobody types one. */
const hasNull = (value) => (typeof value === 'string' ? value.includes('\0') : value !== null && typeof value === 'object' && Object.values(value).some(hasNull));

/** Parsed values land in req.valid. Controllers read only from there. */
export const validate = (schemas) => (req, res, next) => {
  const fields = {};
  req.valid = {};
  for (const [part, schema] of Object.entries(schemas)) {
    if (hasNull(req[part])) throw new AppError('VALIDATION_FAILED', "We couldn't read this request.");
    const result = schema.safeParse(req[part] ?? {});
    if (result.success) req.valid[part] = result.data;
    else for (const issue of result.error.issues) fields[issue.path.join('.') || part] ??= issue.message;
  }
  if (Object.keys(fields).length) throw invalidFields(fields);
  next();
};
