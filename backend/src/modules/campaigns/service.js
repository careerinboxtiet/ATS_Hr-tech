import { randomBytes, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { config } from '#src/config/index.js';
import { withTenant } from '#src/db/tenant.js';
import { parseJd as readJd } from '#src/engine/index.js';
import { invalidFields, notFound } from '#src/lib/app-error.js';
import { paged, toPage } from '#src/lib/paged.js';
import * as audit from '#src/modules/audit/service.js';
import * as notifications from '#src/modules/notifications/service.js';
import * as settings from '#src/modules/settings/service.js';
import * as skills from '#src/modules/skills/service.js';
import * as repository from './repository.js';

/** What a score depends on. Changing any of these makes a new version (HR-03.2). */
const RULES = ['minMonths', 'maxMonths', 'isFresherJob', 'degreeRequired', 'degreeRule', 'keywords', 'weights', 'skills'];
/** Input name → column, for everything that does not touch scores. */
const COLUMNS = {
  title: 'title', department: 'department', location: 'location', openings: 'openings', jdText: 'jd_text', startDate: 'start_date', endDate: 'end_date',
  visibility: 'visibility', ctcMode: 'ctc_mode', noticePeriodMode: 'notice_period_mode',
};
const NEW_CAMPAIGN = {
  minMonths: 0, maxMonths: null, isFresherJob: false, degreeRequired: false, degreeRule: { minLevel: 4, fields: [], orEquivalentExperience: false }, keywords: [], skills: [],
};

export const applyUrl = (slug) => (slug ? `${config.APP_URL}/jobs/${slug}` : null);
const toSummary = (row) => ({
  id: row.id, title: row.title, department: row.department, location: row.location, status: row.status, visibility: row.visibility, startDate: row.starts, endDate: row.ends,
  applyUrl: applyUrl(row.apply_slug), owner: { id: row.owner_id, name: row.owner_name },
  counts: { applicants: row.applicants, newToday: row.new_today, needsAttention: row.needs_attention, shortlisted: row.shortlisted, selected: row.selected },
  daysLeft: row.status === 'active' ? row.days_left : null, pinned: row.pinned, hasOlderScores: row.older_scores > 0,
});

export const list = (ctx, filters) =>
  withTenant(ctx, async (trx) => {
    const skillDbVersion = await skills.currentVersion(trx, ctx.companyId);
    return toPage(await paged(repository.list(trx, ctx, { ...filters, skillDbVersion }), filters), toSummary);
  });

async function detail(trx, ctx, id) {
  const row = await repository.find(trx, ctx, id, await skills.currentVersion(trx, ctx.companyId));
  if (!row) throw notFound();
  const { isUsed, title, ...currentVersion } = await repository.findVersion(trx, row.current_version_id);
  const versions = await repository.listVersions(trx, id);
  return {
    ...toSummary(row), openings: row.openings, jdText: row.jd_text, ctcMode: row.ctc_mode, noticePeriodMode: row.notice_period_mode, publishedAt: row.published_at, currentVersion,
    versions: versions.map((v) => ({ id: v.id, versionNo: v.version_no, createdAt: v.created_at, createdBy: v.full_name })), members: await repository.listMembers(trx, id),
  };
}
export const get = (ctx, id) => withTenant(ctx, (trx) => detail(trx, ctx, id));

/** Rules that need more than one field, and the ones only a published campaign must meet (HR-01.6). */
async function check(trx, c, { published, newSkills = [] }) {
  const fields = {};
  if (c.maxMonths !== null && c.maxMonths < c.minMonths) fields.maxMonths = 'The most cannot be less than the least.';
  if (c.startDate && c.endDate && c.endDate < c.startDate) fields.endDate = 'The closing date is before the start date.';
  if (!(await skills.allExist(trx, newSkills.map((s) => s.skillId)))) fields.skills = 'One of these skills is no longer in the list. Remove it and add it again.';
  if (published && !c.skills.some((s) => s.importance === 'required')) fields.skills ??= 'Add at least one required skill.';
  if (published && !c.jdText) fields.jdText = 'Add the job description. Candidates read it on the job page.';
  if (Object.keys(fields).length) throw invalidFields(fields);
}

const columnsOf = (input) => Object.fromEntries(Object.entries(COLUMNS).filter(([key]) => input[key] !== undefined).map(([key, column]) => [column, input[key]]));

export const create = (ctx, input) =>
  withTenant(ctx, async (trx) => {
    const id = randomUUID();
    const campaign = { weights: await settings.defaultWeights(trx), ...NEW_CAMPAIGN, ...input };
    await check(trx, campaign, { published: false, newSkills: input.skills });
    await repository.insert(trx, ctx, { id, ...columnsOf(campaign) });
    await repository.update(trx, ctx, id, { current_version_id: await repository.insertVersion(trx, ctx, id, { ...campaign, versionNo: 1 }) });
    await audit.record(trx, ctx, { action: 'campaign.created', entityType: 'campaign', entityId: id });
    return detail(trx, ctx, id);
  });

/** The rules without what people see but scores do not: order of skills, and "please check" marks. */
const comparable = (rules) => ({
  ...Object.fromEntries(RULES.map((k) => [k, rules[k]])),
  skills: rules.skills.map((s) => `${s.skillId} ${s.importance}`).sort(),
});

export const update = (ctx, id, input) =>
  withTenant(ctx, async (trx) => {
    const row = await repository.lock(trx, ctx, id);
    if (!row) throw notFound();
    const version = await repository.findVersion(trx, row.current_version_id);
    const next = { jdText: row.jd_text, startDate: row.starts, endDate: row.ends, title: row.title, ...Object.fromEntries(RULES.map((k) => [k, version[k]])), ...input };
    await check(trx, next, { published: row.status !== 'draft', newSkills: input.skills });

    const changes = columnsOf(input);
    // A version that has scored someone stays as it is. An unused one is simply replaced, so drafts do not pile up versions.
    const newVersion = version.isUsed && !isDeepStrictEqual(comparable(next), comparable(version));
    if (newVersion) changes.current_version_id = await repository.insertVersion(trx, ctx, id, { ...next, versionNo: version.versionNo + 1 });
    else if (!version.isUsed && ['title', ...RULES].some((k) => input[k] !== undefined)) {
      await repository.deleteVersion(trx, ctx, version.id);
      changes.current_version_id = await repository.insertVersion(trx, ctx, id, { ...next, versionNo: version.versionNo });
    }
    // A later closing date opens a closed campaign again (HR-02.5).
    const reopens = row.status === 'closed' && input.endDate !== undefined && !(await repository.isOver(trx, ctx, input.endDate));
    if (reopens) Object.assign(changes, { status: 'active', closed_at: null });
    if (Object.keys(changes).length) await repository.update(trx, ctx, id, changes);
    await audit.record(trx, ctx, { action: 'campaign.updated', entityType: 'campaign', entityId: id, after: { fields: Object.keys(input), ...(newVersion && { versionNo: version.versionNo + 1 }), ...(reopens && { status: 'active' }) } });
    return { campaign: await detail(trx, ctx, id), newVersion, scoredApplications: newVersion ? await repository.countScored(trx, id) : 0 };
  });

export const publish = (ctx, id) =>
  withTenant(ctx, async (trx) => {
    const row = await repository.lock(trx, ctx, id);
    if (!row) throw notFound();
    if (row.status === 'closed') throw invalidFields({ endDate: 'Choose a new closing date to open this campaign again.' });
    if (row.status === 'draft') {
      const version = await repository.findVersion(trx, row.current_version_id);
      await check(trx, { ...version, jdText: row.jd_text, startDate: row.starts, endDate: row.ends }, { published: true });
      if (await repository.isOver(trx, ctx, row.ends)) throw invalidFields({ endDate: 'The closing date is in the past.' });
      // 128 random bits: the link cannot be guessed (HR-02.1).
      await repository.update(trx, ctx, id, { status: 'active', published_at: trx.fn.now(), apply_slug: randomBytes(16).toString('base64url') });
      await audit.record(trx, ctx, { action: 'campaign.published', entityType: 'campaign', entityId: id });
    }
    return detail(trx, ctx, id);
  });

export const close = (ctx, id) =>
  withTenant(ctx, async (trx) => {
    const row = await repository.lock(trx, ctx, id);
    if (!row) throw notFound();
    if (row.status === 'active') {
      await repository.update(trx, ctx, id, { status: 'closed', closed_at: trx.fn.now() });
      await audit.record(trx, ctx, { action: 'campaign.closed', entityType: 'campaign', entityId: id, before: { status: 'active' }, after: { status: 'closed' } });
    }
    return detail(trx, ctx, id);
  });

/** Pins are personal: nobody else sees them (HR-13.3). */
export const pin = (ctx, id) => withTenant(ctx, async (trx) => { await requireVisible(trx, ctx, id); await repository.pin(trx, ctx, id); });
export const unpin = (ctx, id) => withTenant(ctx, async (trx) => { await requireVisible(trx, ctx, id); await repository.unpin(trx, ctx, id); });

async function requireStaff(trx, ctx, field, userIds) {
  if ((await repository.countActiveStaff(trx, ctx, userIds)) !== userIds.length) throw invalidFields({ [field]: 'Choose people who work here now.' });
}

/** Shares the campaign with exactly these people (HH-02). The owner always has access and is not one of them. */
export const setMembers = (ctx, id, { userIds }) =>
  withTenant(ctx, async (trx) => {
    const campaign = await repository.lock(trx, ctx, id);
    if (!campaign) throw notFound();
    const before = (await repository.listMembers(trx, id)).map((m) => m.id);
    const after = [...new Set(userIds)].filter((userId) => userId !== campaign.owner_id);
    const added = after.filter((userId) => !before.includes(userId));
    const removed = before.filter((userId) => !after.includes(userId));
    await requireStaff(trx, ctx, 'userIds', added);
    if (added.length) await repository.addMembers(trx, ctx, id, added);
    if (removed.length) await repository.removeMembers(trx, ctx, id, removed);
    if (added.length || removed.length) {
      await audit.record(trx, ctx, { action: 'campaign.members_changed', entityType: 'campaign', entityId: id, before: { userIds: before }, after: { userIds: after } });
      await notifications.notify(trx, ctx, added, { type: 'campaign.shared', title: `${campaign.title} was shared with you`, link: `/app/campaigns/${id}` });
    }
    return { members: await repository.listMembers(trx, id) };
  });

/** The person who had it keeps access only if it is also shared with them (HH-02.2). */
export const setOwner = (ctx, id, { userId }) =>
  withTenant(ctx, async (trx) => {
    const campaign = await repository.lock(trx, ctx, id);
    if (!campaign) throw notFound();
    if (userId !== campaign.owner_id) {
      await requireStaff(trx, ctx, 'userId', [userId]);
      await repository.update(trx, ctx, id, { owner_id: userId });
      await audit.record(trx, ctx, { action: 'campaign.owner_changed', entityType: 'campaign', entityId: id, before: { ownerId: campaign.owner_id }, after: { ownerId: userId } });
      await notifications.notify(trx, ctx, [userId], { type: 'campaign.assigned', title: `You now look after ${campaign.title}`, link: `/app/campaigns/${id}` });
    }
    return toSummary(await repository.find(trx, ctx, id, await skills.currentVersion(trx, ctx.companyId)));
  });

/** Suggestions only: HR checks and saves them (HR-01.2). */
export const parseJd = (ctx, { jdText }) =>
  withTenant(ctx, async (trx) => {
    const jd = readJd(jdText, await skills.getReference(trx, ctx));
    return {
      title: jd.title, skills: jd.skills, minMonths: jd.minMonths, maxMonths: jd.maxMonths, isFresherJob: jd.isFresherJob, degreeRequired: jd.degreeRequired, degreeRule: jd.degreeRule,
      keywords: jd.keywords, titleMatch: { titleId: jd.titleId, family: jd.titleFamily }, problem: jd.problem,
    };
  });

/** Runs every hour in the worker. */
export const closeEnded = () => withTenant({}, repository.closeEnded);

/** The rules an application is scored with. The shared lock keeps them from changing until the score is saved. */
export async function rulesForScoring(trx, ctx, id) {
  const row = await repository.lock(trx, ctx, id, 'forShare');
  const { id: versionId, title, skills: wanted, isUsed, versionNo, ...rules } = await repository.findVersion(trx, row.current_version_id);
  return { versionId, job: { title, skills: wanted, ...rules } };
}
export const markUsed = (trx, ctx, versionId) => repository.markUsed(trx, ctx, versionId);

/** The campaign's owner and the people it is shared with. */
export async function team(trx, ctx, id) {
  const { owner_id: owner } = await repository.lock(trx, ctx, id, 'forShare');
  return [...new Set([owner, ...(await repository.listMembers(trx, id)).map((m) => m.id)])];
}
export async function requireVisible(trx, ctx, id) {
  const row = await repository.find(trx, ctx, id, '');
  if (!row) throw notFound();
  return row;
}
export const unfinishedOf = (trx, ctx, ownerId) => repository.unfinishedOf(trx, ctx, ownerId);
