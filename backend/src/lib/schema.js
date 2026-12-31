import { z } from 'zod';
import { PAGE_SIZE, PAGE_SIZE_MAX } from '#src/constants/index.js';

/** Pieces of request shapes that many routes share. */
export const idParam = { params: z.strictObject({ id: z.uuid('This link is not valid.') }) };
export const paging = { page: z.coerce.number().int().min(1).max(10_000).default(1), pageSize: z.coerce.number().int().min(1).max(PAGE_SIZE_MAX).default(PAGE_SIZE) };
export const search = z.string().trim().max(100, 'Use at most 100 characters.').optional();
export const text = (max, message = 'This cannot be empty.') => z.string(message).trim().min(1, message).max(max, `Use at most ${max.toLocaleString('en-IN')} characters.`);
/** Empty means none. */
export const optionalText = (max) => z.string().trim().max(max, `Use at most ${max} characters.`).nullable().transform((v) => v || null);
export const dateRange = { from: z.iso.date('Enter a valid date.').optional(), to: z.iso.date('Enter a valid date.').optional() };
