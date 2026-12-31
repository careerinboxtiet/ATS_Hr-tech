import { SOURCE_LABELS, STAGE_LABELS } from '#src/constants/index.js';
import { withTenant } from '#src/db/tenant.js';
import { findTitle, relatedMonths, tokenize } from '#src/engine/index.js';
import { today } from '#src/lib/time.js';
import { workbook } from '#src/lib/xlsx.js';
import * as applications from '#src/modules/applications/service.js';
import * as audit from '#src/modules/audit/service.js';
import * as campaigns from '#src/modules/campaigns/service.js';
import * as resumes from '#src/modules/resumes/service.js';
import * as skills from '#src/modules/skills/service.js';

// ponytail: made in memory while the person waits. A campaign is far below this; stream the sheet if one ever gets near it.
const ROWS_MAX = 10_000;
const NOTE = 'Scores support a decision. They do not make it.';
const years = (months) => (months === null || months === undefined ? null : Math.round(months / 1.2) / 10);
/** Midnight in UTC of that day in the company, which is how a spreadsheet date is counted. */
const dayOf = (at, timeZone) => new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone }).format(at)}T00:00:00Z`);

/** Column name, width, value (MVP-Tech-Doc §10). */
const COLUMNS = [
  ['Rank', 7, (r, i) => (r.jd_match === null ? null : i + 1)], ['Name', 26, (r) => r.full_name], ['Email', 30, (r) => r.email], ['Phone', 18, (r) => r.phone],
  ['JD Match', 10, (r) => r.jd_match], ['Resume Quality', 15, (r) => r.quality], ['Parse rate %', 12, (r) => (r.parse_rate === null ? null : Number(r.parse_rate))],
  ['Missing required skills', 36, (r) => (r.missing_required ?? []).map((s) => s.name).join(', ')], ['Total experience (years)', 22, (r) => years(r.experience_months)], ['Related experience (years)', 24, (r) => years(r.related)],
  ['Notice period (days)', 19, (r) => r.notice_period_days], ['Current CTC (₹ per year)', 22, (r) => r.current_ctc], ['Expected CTC (₹ per year)', 23, (r) => r.expected_ctc],
  ['Stage', 13, (r) => STAGE_LABELS[r.stage]], ['Source', 13, (r) => SOURCE_LABELS[r.source]], ['Applied on', 12, (r) => r.applied],
];

/**
 * The ranked list as the person sees it now, as an Excel file (HR-11). It is made as that person, so it can only hold what they
 * may see, and it goes straight to them: nothing is stored, so nothing has to be deleted later.
 */
export const ranked = (ctx, campaignId, filters) =>
  withTenant(ctx, async (trx) => {
    const campaign = await campaigns.requireVisible(trx, ctx, campaignId);
    const rows = await applications.listForExport(trx, ctx, campaignId, filters, ROWS_MAX);
    const family = findTitle(await skills.getReference(trx, ctx), tokenize(campaign.title))?.title.family ?? null;
    const experiences = await resumes.experiencesOf(trx, rows.map((r) => r.parse_id).filter(Boolean));
    const people = rows.map((r) => ({ ...r, related: relatedMonths(experiences.get(r.parse_id) ?? [], family, r.as_of), applied: dayOf(r.submitted_at, campaign.timezone) }));
    await audit.record(trx, ctx, { action: 'export.created', entityType: 'campaign', entityId: campaignId, after: { rows: rows.length } });
    return {
      name: `${campaign.title.replace(/[\\/:*?"<>|]/g, ' ').trim()} ${today(campaign.timezone)}.xlsx`,
      bytes: workbook({ name: 'Candidates', widths: COLUMNS.map((c) => c[1]), headerRow: 2, rows: [[campaign.title], [NOTE], COLUMNS.map((c) => c[0]), ...people.map((r, i) => COLUMNS.map(([, , value]) => value(r, i)))] }),
    };
  });
