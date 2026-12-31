import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { z } from 'zod';
import { NAME_MAX } from '#src/constants/index.js';

const text = (max) => z.string().trim().min(1, 'This cannot be empty.').max(max, `Use at most ${max} characters.`);
const thisYear = () => new Date().getFullYear();
const month = z.strictObject({ year: z.int().min(1950, 'Check the year.').refine((y) => y <= thisYear() + 6, 'Check the year.'), month: z.int().min(1).max(12) });

const link = z.string().trim().max(300).refine((v) => URL.canParse(/^https?:\/\//i.test(v) ? v : `https://${v}`) && /\w\.\w/.test(v) && !/\s/.test(v), 'Enter a valid link.');
/** What may be stored under each field. Null clears a wrong value. */
const VALUES = {
  name: text(NAME_MAX), headline: text(NAME_MAX), email: z.email('Enter a valid email address.').max(254),
  phone: z.string().transform((value, ctx) => {
    const phone = parsePhoneNumberFromString(value, 'IN');
    if (phone?.isValid()) return phone.number;
    ctx.addIssue({ code: 'custom', message: 'Enter a valid phone number.' });
    return z.NEVER;
  }),
  linkedin: link, github: link, portfolio: link,
};
const field = z.discriminatedUnion('key', Object.entries(VALUES).map(([key, value]) => z.strictObject({ key: z.literal(key), value: value.nullable() })), 'This detail cannot be changed.');

export const editBody = z.strictObject({
  fields: z.array(field).max(7).optional(),
  experiences: z.array(z.strictObject({ id: z.uuid(), title: text(200).optional(), employer: text(200).nullable().optional(), start: month.optional(), end: month.nullable().optional(), isCurrent: z.boolean().optional() })).max(50).optional(),
  educations: z.array(z.strictObject({ id: z.uuid(), degree: text(200).optional(), fieldOfStudy: text(200).nullable().optional(), institute: text(300).nullable().optional() })).max(20).optional(),
});
export const update = { body: editBody };
