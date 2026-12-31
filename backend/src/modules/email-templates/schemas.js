import { z } from 'zod';
import { EDITABLE_TEMPLATES } from '#src/constants/index.js';
import { text } from '#src/lib/schema.js';

export const get = { params: z.strictObject({ key: z.enum(EDITABLE_TEMPLATES, 'There is no such email.') }) };
export const update = { ...get, body: z.strictObject({ subject: text(200, 'Enter a subject.'), body: text(10_000, 'Write the email.') }) };
