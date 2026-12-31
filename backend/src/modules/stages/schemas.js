import { z } from 'zod';
import { BULK_STAGE_MAX, STAFF_STAGES, STAGES } from '#src/constants/index.js';
import { idParam } from '#src/lib/schema.js';
import { message } from '#src/modules/application-emails/schemas.js';

const expectedStage = z.enum(STAGES, 'Reload the page and try again.');
const move = {
  to: z.enum(STAFF_STAGES, 'Choose a stage.'), reason: z.string().trim().max(1000, 'Use at most 1,000 characters.').optional(), email: message.optional(), emailConfirmed: z.boolean().default(false),
};
export const one = { ...idParam, body: z.strictObject({ expectedStage, ...move }) };
export const many = { ...idParam, body: z.strictObject({
  items: z.array(z.strictObject({ applicationId: z.uuid(), expectedStage })).min(1, 'Choose at least one candidate.').max(BULK_STAGE_MAX, `Move at most ${BULK_STAGE_MAX} at once.`)
    .refine((items) => new Set(items.map((i) => i.applicationId)).size === items.length, 'A candidate is listed twice.'),
  ...move,
}) };
