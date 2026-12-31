import { z } from 'zod';
import { idParam } from '#src/lib/schema.js';
import { email, fullName } from '#src/modules/auth/schemas.js';

const zones = new Set(Intl.supportedValuesOf('timeZone')).add('Asia/Kolkata').add('UTC');

export const list = {
  query: z.strictObject({ status: z.enum(['active', 'suspended']).optional(), q: z.string().trim().max(100).optional() }),
};
const name = z.string('Enter the company name.').trim().min(2, 'Enter the company name.').max(120, 'Use at most 120 characters.');
const timezone = z.string().refine((v) => zones.has(v), 'Choose a valid time zone.');
export const create = {
  body: z.strictObject({
    name,
    slug: z.string('Enter a short name.')
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use small letters, numbers and single dashes.').max(60, 'Use at most 60 characters.'),
    timezone: timezone.default('Asia/Kolkata'),
    superAdmin: z.strictObject({ email, fullName }),
  }),
};
/** The short name stays: links and people may use it. */
export const update = { ...idParam, body: z.strictObject({ name: name.optional(), timezone: timezone.optional(), status: z.enum(['active', 'suspended']).optional() }).refine((v) => Object.keys(v).length, 'Nothing to change.') };
