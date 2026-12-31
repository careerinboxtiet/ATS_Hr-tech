import { z } from 'zod';
import { ATTENTION_REASONS } from '#src/constants/index.js';
import { idParam, paging } from '#src/lib/schema.js';
import { editBody } from '#src/modules/resumes/schemas.js';

export const byId = idParam;
export const get = { ...idParam, query: z.strictObject(paging) };
export const attention = { ...idParam, query: z.strictObject({ reason: z.enum(ATTENTION_REASONS, 'This filter is not valid.').optional(), ...paging }) };
export const resolve = {
  ...idParam,
  body: z.discriminatedUnion('action', [
    z.strictObject({ action: z.literal('set_email'), email: z.string().trim().pipe(z.email('Enter a valid email address.').max(254)) }),
    ...['keep_existing', 'use_new', 'discard'].map((action) => z.strictObject({ action: z.literal(action) })),
  ], 'Choose what to do with this file.'),
};
export const correct = { ...idParam, body: editBody };
