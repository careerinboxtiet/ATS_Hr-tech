import { z } from 'zod';
import { dateRange, text } from '#src/lib/schema.js';

export const get = { query: z.strictObject({ view: z.enum(['hr', 'company']).default('hr'), ...dateRange }) };
export const search = { query: z.strictObject({ q: text(100, 'Enter at least 2 characters.').min(2, 'Enter at least 2 characters.') }) };
