import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { z } from 'zod';
import { THEMES } from '#src/constants/index.js';
import { fullName } from '#src/modules/auth/schemas.js';

const phone = z.string().transform((value, ctx) => {
  const parsed = parsePhoneNumberFromString(value, 'IN');
  if (parsed?.isValid()) return parsed.number;
  ctx.addIssue({ code: 'custom', message: 'Enter a valid phone number.' });
  return z.NEVER;
});

export const updateMe = {
  body: z.strictObject({
    fullName: fullName.optional(),
    theme: z.enum(THEMES).optional(),
    phone: phone.nullable().optional(),
  }),
};
