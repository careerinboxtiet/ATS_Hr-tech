import { contains } from '#src/lib/paged.js';

// Only views made for the public are read here (05 §11.3).
const COLUMNS = ['j.apply_slug', 'j.title', 'j.company_name', 'j.location', 'j.department', 'j.min_months', 'j.max_months', 'j.is_fresher_job', 'j.visibility', 'j.apply_state', 'j.jd_text', 'j.notice_period_mode', 'j.ctc_mode'];
const jobs = (trx) => trx('public_api.public_jobs as j').select(COLUMNS).select(trx.raw('j.start_date::text as starts, j.end_date::text as ends'));

export const list = (trx, { q, location, minExp, maxExp }) => jobs(trx).where({ 'j.visibility': 'public', 'j.apply_state': 'open' }).modify((query) => {
  if (q) query.where((w) => { contains(w, 'j.title', q); w.orWhereRaw('position(lower(?) in lower(j.company_name)) > 0', [q]).orWhereRaw('position(lower(?) in lower(j.location)) > 0', [q])
    .orWhereExists(trx('public_api.public_job_skills as s').whereRaw('s.apply_slug = j.apply_slug').whereRaw('position(lower(?) in lower(s.name)) > 0', [q])); });
  if (location) contains(query, 'j.location', location);
  // Jobs that suit someone with this much experience.
  if (maxExp !== undefined) query.where('j.min_months', '<=', maxExp);
  if (minExp !== undefined) query.where((w) => w.whereNull('j.max_months').orWhere('j.max_months', '>=', minExp));
}).orderBy([{ column: 'j.published_at', order: 'desc' }, 'j.apply_slug']);

export const find = (trx, slug) => jobs(trx).where('j.apply_slug', slug).first();
export const skillsOf = (trx, slugs) => trx('public_api.public_job_skills').whereIn('apply_slug', slugs).orderByRaw(`importance = 'preferred', name`);
export const target = (trx, slug) => trx.raw('select campaign_id as "campaignId", company_id as "companyId" from public_api.apply_target(?)', [slug]).then((r) => r.rows[0]);
