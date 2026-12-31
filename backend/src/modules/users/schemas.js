import { z } from 'zod';
import { STAFF_ROLES } from '#src/constants/index.js';
import { email, fullName } from '#src/modules/auth/schemas.js';

const role = z.enum(STAFF_ROLES, 'Choose HR, Head HR or SuperAdmin.');
const id = { params: z.strictObject({ id: z.uuid('This link is not valid.') }) };

export const list = {
  query: z.strictObject({ status: z.enum(['invited', 'active', 'deactivated']).optional(), role: role.optional() }),
};
export const invite = { body: z.strictObject({ email, fullName, role }) };
export const inviteAgain = id;
export const update = {
  ...id,
  body: z.strictObject({ role: role.optional(), status: z.enum(['active', 'deactivated']).optional() })
    .refine((v) => v.role || v.status, 'Nothing to change.'),
};
