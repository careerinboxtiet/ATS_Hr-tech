import { randomUUID } from 'node:crypto';
import { ROLES } from '#src/constants/index.js';
import { withTenant } from '#src/db/tenant.js';
import { AppError, invalidFields, notFound } from '#src/lib/app-error.js';
import { paged, toPage } from '#src/lib/paged.js';
import * as applications from '#src/modules/applications/service.js';
import * as campaigns from '#src/modules/campaigns/service.js';
import * as notifications from '#src/modules/notifications/service.js';
import * as users from '#src/modules/users/service.js';
import * as repository from './repository.js';

const toTask = (ctx) => (t) => ({
  id: t.id, title: t.title, assignee: { id: t.assigned_to, name: t.assignee_name }, createdBy: { id: t.created_by, name: t.creator_name }, dueAt: t.due_at, status: t.status,
  // Overdue is worked out when it is read, never stored (HR-09.3).
  state: t.status === 'done' ? 'done' : t.is_overdue ? 'overdue' : 'pending', completedAt: t.completed_at, canEdit: mayEdit(ctx, t),
  campaign: t.visible_campaign_id && { id: t.visible_campaign_id, title: t.campaign_title }, application: t.visible_application_id && { id: t.visible_application_id, name: t.candidate_name },
});
const mayEdit = (ctx, task) => ctx.role !== ROLES.HR || task.created_by === ctx.userId;

export const list = (ctx, filters) => withTenant(ctx, async (trx) => toPage(await paged(repository.list(trx, ctx, filters), filters), toTask(ctx)));

/** HR gives tasks to themselves, Head HR also to HR and other Head HR, a SuperAdmin to anyone (HR-09.2). */
async function checkAssignee(trx, ctx, assigneeId) {
  if (assigneeId === ctx.userId) return;
  if (ctx.role === ROLES.HR) throw new AppError('NOT_ALLOWED', 'You can only give tasks to yourself.');
  const role = await users.activeRole(trx, ctx, assigneeId);
  if (!role) throw invalidFields({ assigneeId: 'Choose someone who works here.' });
  if (ctx.role === ROLES.HEAD_HR && role === ROLES.SUPERADMIN) throw invalidFields({ assigneeId: 'You can give tasks to HR and Head HR.' });
}
const tell = (trx, ctx, assigneeId, title) => notifications.notify(trx, ctx, [assigneeId], { type: 'task.assigned', title: `New task: ${title}`, link: '/app/tasks' });

export const create = (ctx, { title, assigneeId = ctx.userId, dueAt, campaignId, applicationId }) =>
  withTenant(ctx, async (trx) => {
    await checkAssignee(trx, ctx, assigneeId);
    const about = applicationId ? (await applications.requireApplication(trx, ctx, applicationId)).campaign_id : campaignId;
    if (about && !applicationId) await campaigns.requireVisible(trx, ctx, about);
    const id = randomUUID();
    await repository.insert(trx, ctx, { id, title, assigned_to: assigneeId, due_at: dueAt, campaign_id: about ?? null, application_id: applicationId ?? null });
    await tell(trx, ctx, assigneeId, title);
    return toTask(ctx)(await repository.find(trx, ctx, id));
  });

export const update = (ctx, id, { title, dueAt, status, assigneeId }) =>
  withTenant(ctx, async (trx) => {
    const task = await repository.find(trx, ctx, id);
    if (!task) throw notFound();
    // Someone else's plan: the person it was given to finishes it, they do not rewrite it.
    if ((title ?? dueAt ?? assigneeId) !== undefined && !mayEdit(ctx, task)) throw new AppError('NOT_ALLOWED', 'Only the person who made this task can change it.');
    const changes = { ...(title && { title }), ...(dueAt && { due_at: dueAt }), ...(status && status !== task.status && { status, completed_at: status === 'done' ? trx.fn.now() : null }) };
    if (assigneeId && assigneeId !== task.assigned_to) {
      await checkAssignee(trx, ctx, assigneeId);
      changes.assigned_to = assigneeId;
      await tell(trx, ctx, assigneeId, title ?? task.title);
    }
    if (Object.keys(changes).length) await repository.update(trx, ctx, id, changes);
    return toTask(ctx)(await repository.find(trx, ctx, id));
  });

/** Runs every morning in the worker. */
export const remind = () => withTenant({}, repository.remind);
