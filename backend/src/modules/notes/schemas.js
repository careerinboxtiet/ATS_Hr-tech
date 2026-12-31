import { z } from 'zod';
import { NOTE_MAX } from '#src/constants/index.js';
import { idParam, text } from '#src/lib/schema.js';

const body = text(NOTE_MAX, 'Write the note.');
const visibility = z.enum(['private', 'shared']);
export const list = idParam;
export const add = { ...idParam, body: z.strictObject({ body, visibility: visibility.default('private') }) };
export const update = { ...idParam, body: z.strictObject({ body: body.optional(), visibility: visibility.optional() }).refine((v) => v.body || v.visibility, 'Nothing to change.') };
