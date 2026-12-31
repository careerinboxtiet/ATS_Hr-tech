import { z } from 'zod';
import { TASK_TITLE_MAX } from '#src/constants/index.js';
import { idParam, paging, text } from '#src/lib/schema.js';

const title = text(TASK_TITLE_MAX, 'Enter what needs to be done.');
const dueAt = z.iso.datetime({ offset: true, error: 'Choose a date and time.' });
export const list = { query: z.strictObject({ tab: z.enum(['pending', 'overdue', 'done']).optional(), assignee: z.uuid().optional(), due: z.literal('week').optional(), ...paging }) };
export const create = { body: z.strictObject({ title, dueAt, assigneeId: z.uuid('Choose a person.').optional(), campaignId: z.uuid().optional(), applicationId: z.uuid().optional() }) };
export const update = { ...idParam, body: z.strictObject({ title: title.optional(), dueAt: dueAt.optional(), status: z.enum(['pending', 'done']).optional(), assigneeId: z.uuid('Choose a person.').optional() }).refine((v) => Object.keys(v).length, 'Nothing to change.') };
