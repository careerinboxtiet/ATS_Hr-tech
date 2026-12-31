import { z } from 'zod';
import { idParam, paging } from '#src/lib/schema.js';
import { slug } from '#src/modules/public-jobs/schemas.js';

const rupees = z.int('Enter a whole amount in rupees.').min(0, 'Enter 0 or more.').max(1_000_000_000, 'Check the amount.').optional();
export const list = { query: z.strictObject({ slug: slug.optional(), ...paging }) };
export const get = idParam;
export const apply = { body: z.strictObject({
  campaignSlug: slug, noticePeriodDays: z.int('Enter whole days.').min(0, 'Enter 0 or more.').max(365, 'Enter 365 days or less.').optional(), currentCtc: rupees, expectedCtc: rupees,
  consent: z.literal(true, 'Tick the box to send your application.'), noticeVersion: z.string().max(40),
}) };
export const withdraw = { ...idParam, body: z.strictObject({ confirm: z.literal(true, 'Confirm that you want to withdraw.') }) };
