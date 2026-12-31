import { z } from 'zod';
import { PAGE_SIZE_MAX } from '#src/constants/index.js';
import { paging } from '#src/lib/schema.js';

export const list = { query: z.strictObject({ unread: z.literal('1').optional(), ...paging }) };
export const markRead = { body: z.union([z.strictObject({ ids: z.array(z.uuid()).min(1).max(PAGE_SIZE_MAX) }), z.strictObject({ all: z.literal(true) })], 'Choose what to mark as read.') };
