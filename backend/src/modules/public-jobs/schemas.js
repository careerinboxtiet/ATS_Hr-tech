import { z } from 'zod';
import { paging, search } from '#src/lib/schema.js';

const months = z.coerce.number().int().min(0).max(600).optional();
export const slug = z.string().regex(/^[\w-]{16,40}$/, 'This link is not valid.');
export const list = { query: z.strictObject({ q: search, location: search, minExp: months, maxExp: months, ...paging }) };
export const get = { params: z.strictObject({ slug }) };
