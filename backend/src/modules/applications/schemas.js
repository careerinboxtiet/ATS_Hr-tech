import { z } from 'zod';
import { STAGES } from '#src/constants/index.js';
import { dateRange, idParam, paging, search } from '#src/lib/schema.js';

const MESSAGE = 'This filter is not valid.';
/** "60-100", "60-" or "-100". Whole numbers, both ends included. */
const range = (max) => z.string().regex(/^(\d*)-(\d*)$/, MESSAGE).transform((v) => { const [min, high] = v.split('-').map((n) => (n === '' ? null : Number(n))); return { min, max: high }; })
  .refine((r) => (r.min ?? 0) <= (r.max ?? max) && (r.max ?? 0) <= max && (r.min !== null || r.max !== null), MESSAGE).optional();

/** The list's filters are its web address (03 §5.2), so a shared link shows the same list. */
export const filters = {
  stage: z.string().transform((v) => v.split(',')).pipe(z.array(z.enum(STAGES, MESSAGE)).max(STAGES.length)).optional(),
  jd: range(100), q_score: range(100), parse: range(100), exp: range(1200), notice: range(3650), ctc: range(1_000_000_000),
  skill: z.uuid(MESSAGE).optional(), missing: z.union([z.literal('none'), z.uuid(MESSAGE)]).optional(), source: z.enum(['link', 'bulk'], MESSAGE).optional(),
  name: search, older: z.literal('1', MESSAGE).optional(), sort: z.enum(['jd_desc', 'jd_asc', 'quality_desc', 'applied_desc', 'name_asc'], MESSAGE).default('jd_desc'),
};
export const list = { ...idParam, query: z.strictObject({ ...filters, ...paging }) };
export const listAll = { query: z.strictObject({
  stage: filters.stage, jd: filters.jd, source: filters.source, name: filters.name, sort: filters.sort.default('applied_desc'), campaign: z.uuid(MESSAGE).optional(), owner: z.uuid(MESSAGE).optional(), ...dateRange, ...paging }) };
export const listTop = { query: z.strictObject({ limit: z.coerce.number().int().min(1).max(50).default(50) }) };
export const get = idParam;
export const file = { ...idParam, query: z.strictObject({ view: z.literal('1').optional() }) };
