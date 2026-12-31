import { z } from 'zod';
import { CAMPAIGN_STATUSES, FIELD_MODES, JD_MAX, KEYWORDS_MAX, KEYWORD_MAX, TITLE_MAX, VISIBILITIES, WEIGHT_KEYS } from '#src/constants/index.js';
import { dateRange, idParam, optionalText, paging, search, text } from '#src/lib/schema.js';

const months = z.int('Enter whole months.').min(0, 'Enter 0 or more.').max(600, 'Enter 50 years or less.');
const date = z.iso.date('Enter a valid date.').nullable();
const jdText = z.string().trim().max(JD_MAX, `Use at most ${JD_MAX.toLocaleString('en-IN')} characters.`);
const weight = z.int('Use whole numbers.').min(0, 'Use 0 or more.').max(100, 'Use 100 or less.');

export const weights = z.strictObject({ ...Object.fromEntries(WEIGHT_KEYS.map((k) => [k, weight])), hard_skills: weight.min(1, 'Must be more than 0.') })
  .refine((w) => WEIGHT_KEYS.reduce((sum, k) => sum + w[k], 0) === 100, 'Weights must total 100.');

const input = {
  title: text(TITLE_MAX, 'Enter the job title.').min(2, 'Enter the job title.'),
  department: optionalText(80), location: optionalText(80), openings: z.int('Enter a whole number.').min(1, 'Enter 1 or more.').max(10_000, 'Enter 10,000 or less.'),
  jdText, minMonths: months, maxMonths: months.nullable(), isFresherJob: z.boolean(), degreeRequired: z.boolean(),
  degreeRule: z.strictObject({ minLevel: z.int().min(1).max(6), fields: z.array(text(60)).max(10, 'Use at most 10 fields.'), orEquivalentExperience: z.boolean() }),
  keywords: z.array(text(KEYWORD_MAX)).max(KEYWORDS_MAX, `Use at most ${KEYWORDS_MAX} keywords.`), weights,
  skills: z.array(z.strictObject({ skillId: z.uuid(), importance: z.enum(['required', 'preferred']), needsReview: z.boolean().default(false) })).max(60, 'Use at most 60 skills.')
    .refine((list) => new Set(list.map((s) => s.skillId)).size === list.length, 'A skill is listed twice.'),
  startDate: date, endDate: date, visibility: z.enum(VISIBILITIES), ctcMode: z.enum(FIELD_MODES), noticePeriodMode: z.enum(FIELD_MODES),
};
const partial = z.strictObject(input).partial();

export const list = { query: z.strictObject({ status: z.enum(CAMPAIGN_STATUSES).optional(), q: search, owner: z.uuid().optional(), ...dateRange, ...paging }) };
export const create = { body: partial.required({ title: true }) };
export const get = idParam;
export const setMembers = { ...idParam, body: z.strictObject({ userIds: z.array(z.uuid()).max(100, 'Share with at most 100 people.') }) };
export const setOwner = { ...idParam, body: z.strictObject({ userId: z.uuid('Choose a person.') }) };
export const update = { ...idParam, body: partial.refine((v) => Object.keys(v).length, 'Nothing to change.') };
export const parseJd = { body: z.strictObject({ jdText: jdText.min(1, 'Paste the job description.') }) };
