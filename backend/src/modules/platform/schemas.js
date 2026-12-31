import { z } from 'zod';
import { REASON_MAX } from '#src/constants/index.js';
import { dateRange, idParam, paging, search } from '#src/lib/schema.js';

export const activity = { query: z.strictObject(dateRange) };
export const campaigns = { query: z.strictObject({ companyId: z.uuid().optional(), status: z.enum(['draft', 'active', 'closed']).optional(), q: search, ...paging }) };
export const applications = { ...idParam, query: z.strictObject(paging) };
export const view = { ...idParam, body: z.strictObject({ reason: z.string().trim().max(REASON_MAX, `Use at most ${REASON_MAX} characters.`).default('') }) };
