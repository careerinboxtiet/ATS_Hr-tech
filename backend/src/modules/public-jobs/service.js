import { withTenant } from '#src/db/tenant.js';
import { notFound } from '#src/lib/app-error.js';
import { paged, toPage } from '#src/lib/paged.js';
import * as settings from '#src/modules/settings/service.js';
import * as repository from './repository.js';

const NOBODY = {};
const base = (row) => ({ slug: row.apply_slug, title: row.title, companyName: row.company_name, location: row.location, minMonths: row.min_months, maxMonths: row.max_months, endDate: row.ends });

export const list = (filters) =>
  withTenant(NOBODY, async (trx) => {
    const page = await paged(repository.list(trx, filters), filters);
    const skills = await repository.skillsOf(trx, page.rows.map((r) => r.apply_slug));
    return toPage(page, (row) => ({ ...base(row), skills: skills.filter((s) => s.apply_slug === row.apply_slug).map((s) => s.name) }));
  });

export const get = (slug) =>
  withTenant(NOBODY, async (trx) => {
    const row = await repository.find(trx, slug);
    if (!row) throw notFound();
    const skills = await repository.skillsOf(trx, [slug]);
    const named = (importance) => skills.filter((s) => s.importance === importance).map((s) => s.name);
    return {
      ...base(row), department: row.department, isFresherJob: row.is_fresher_job, description: row.jd_text, skills: { required: named('required'), preferred: named('preferred') }, startDate: row.starts,
      applyState: row.apply_state, noticePeriodMode: row.notice_period_mode, ctcMode: row.ctc_mode, linkOnly: row.visibility === 'link_only', noticeVersion: await settings.noticeVersion(trx),
    };
  });

/** Which campaign and company an apply link belongs to. */
export const target = (slug) =>
  withTenant(NOBODY, async (trx) => {
    const found = await repository.target(trx, slug);
    if (!found) throw notFound();
    return found;
  });
