import { ROLES, STAGE_LABELS } from '#src/constants/index.js';
import { withTenant } from '#src/db/tenant.js';
import { AppError } from '#src/lib/app-error.js';
import * as campaigns from '#src/modules/campaigns/service.js';
import * as emails from '#src/modules/emails/service.js';
import * as repository from './repository.js';

const ACTIVITY = 10;
const PINNED_MAX = 12;
const CAMPAIGNS_MAX = 100;
const FOUND_MAX = 5;

const describe = ({ moves, applied, uploads }) => [
  ...moves.map((m) => ({ at: m.at, link: `/app/applications/${m.id}`, text: m.stage === 'withdrawn' ? `${m.person} withdrew from ${m.title}` : `${m.who ?? 'Someone'} moved ${m.person} to ${STAGE_LABELS[m.stage]}` })),
  ...applied.map((a) => ({ at: a.at, link: `/app/applications/${a.id}`, text: `${a.person} applied for ${a.title}` })),
  ...uploads.map((u) => ({ at: u.at, link: `/app/uploads/${u.id}`, text: `${u.who} uploaded ${u.total} ${u.total === 1 ? 'resume' : 'resumes'} to ${u.title}` })),
].sort((a, b) => b.at - a.at).slice(0, ACTIVITY);

/** S14, and the side column of S24: the campaigns this person can see and what happened in them. */
export async function mine(ctx) {
  const pinned = await campaigns.list(ctx, { pinned: true, page: 1, pageSize: PINNED_MAX });
  return withTenant(ctx, async (trx) => {
    const { active, applicants, shortlisted, selected } = await repository.tiles(trx, ctx);
    return { tiles: { activeCampaigns: active, applicants, shortlisted, selected }, pinned: pinned.items, recentActivity: describe(await repository.activity(trx, ctx, ACTIVITY)) };
  });
}

const COUNTS = ['applicants', 'unreviewed', 'shortlisted', 'selected', 'rejected'];
const add = (rows) => Object.fromEntries(COUNTS.map((k) => [k, rows.reduce((sum, r) => sum + r[k], 0)]));

/** S24. Campaigns count when they were created in the range, applicants when they applied in it (SA-01). */
export function company(ctx, range) {
  if (ctx.role !== ROLES.SUPERADMIN) throw new AppError('NOT_ALLOWED', "You don't have access to this.");
  return withTenant(ctx, async (trx) => {
    const rows = await repository.campaigns(trx, ctx, range);
    const created = rows.filter((r) => r.is_new);
    const owners = Map.groupBy(rows.filter((r) => r.is_new || r.applicants), (r) => r.owner_id);
    return {
      totals: { campaigns: created.length, active: created.filter((r) => r.status === 'active').length, closed: created.filter((r) => r.status === 'closed').length, ...add(rows) },
      byCampaign: rows.filter((r) => r.is_new || r.applicants).slice(0, CAMPAIGNS_MAX).map((r) => ({ id: r.id, title: r.title, status: r.status, owner: { id: r.owner_id, name: r.owner_name }, ...add([r]) })),
      byHr: [...owners].map(([id, own]) => ({ user: { id, name: own[0].owner_name }, campaigns: own.filter((r) => r.is_new).length, ...add(own) })).sort((a, b) => a.user.name.localeCompare(b.user.name)),
      smtpMissing: !await emails.canSend(trx), failedEmails: await emails.recentlyFailed(trx, ctx), waitingNotices: await emails.waitingNotices(trx, ctx),
    };
  });
}

export const team = (ctx) =>
  withTenant(ctx, async (trx) => (await repository.team(trx, ctx)).map((r) => ({
    user: { id: r.id, name: r.full_name, role: r.role }, activeCampaigns: r.active_campaigns, unreviewed: r.unreviewed, pendingTasks: r.pending_tasks, overdueTasks: r.overdue_tasks,
  })));

export const search = (ctx, { q }) =>
  withTenant(ctx, async (trx) => ({
    campaigns: await repository.findCampaigns(trx, ctx, q, FOUND_MAX),
    candidates: (await repository.findCandidates(trx, ctx, q, FOUND_MAX)).map((c) => ({ applicationId: c.id, name: c.full_name, jobTitle: c.title })),
  }));
