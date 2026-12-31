import { z } from 'zod';
import { TEMPLATE_KEYS } from '#src/constants/index.js';
import { idParam, text } from '#src/lib/schema.js';

const extras = {
  interviewDate: z.iso.datetime({ local: true, precision: -1, error: 'Enter a valid date and time.' }).optional(),
  interviewPlace: z.string().trim().max(300, 'Use at most 300 characters.').optional(),
};
/** What HR may change before an email goes out. Left out, the company's template is used. */
export const message = z.strictObject({ subject: text(200, 'Enter a subject.').optional(), body: text(10_000, 'Write the email.').optional(), ...extras });
export const send = { ...idParam, body: z.strictObject({ templateKey: z.enum(TEMPLATE_KEYS), ...message.shape }) };
export const preview = send;
