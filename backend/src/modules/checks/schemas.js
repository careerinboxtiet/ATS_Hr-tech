import { z } from 'zod';
import { JD_MAX } from '#src/constants/index.js';

export const create = { body: z.strictObject({ jdText: z.string().trim().max(JD_MAX, 'Use at most 20,000 characters.').optional() }) };
export const get = { params: z.strictObject({ id: z.uuid('This link is not valid.') }) };
