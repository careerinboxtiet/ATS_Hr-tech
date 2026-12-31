import { REVIEWED_STAGES, STAGE_LABELS } from '#src/constants/index.js';
import { withTenant } from '#src/db/tenant.js';
import { AppError, invalidFields, notFound } from '#src/lib/app-error.js';
import * as applicationEmails from '#src/modules/application-emails/service.js';
import * as audit from '#src/modules/audit/service.js';
import * as campaigns from '#src/modules/campaigns/service.js';
import * as events from '#src/modules/events/service.js';
import * as notifications from '#src/modules/notifications/service.js';
import * as repository from './repository.js';

const EMAIL_FOR = { screened: 'stage_screened', shortlisted: 'shortlisted', interview: 'interview_invite', selected: 'selected', rejected: 'rejected' };

/**
 * The only place that changes a stage for staff, and it needs a person (INV-05). Everything is written together or not at
 * all: the stage, its history, the audit row, the candidate's notification and the email.
 */
async function moveOne(trx, ctx, id, { to, expectedStage, reason, email }, knownTeam) {
  const application = await repository.lock(trx, ctx, id);
  if (!application) throw notFound();
  const from = application.stage;
  if (from !== expectedStage) {
    const last = await repository.lastMove(trx, id);
    const who = last?.full_name ?? 'The candidate';
    throw new AppError('STAGE_CHANGED', from === 'withdrawn' ? 'This candidate has withdrawn.' : `${who} moved this candidate to ${STAGE_LABELS[from]}.`, { details: { currentStage: from, movedBy: last?.full_name ?? null, movedAt: last?.moved_at } });
  }
  // Someone turned down who then took back their consent keeps "Rejected", and stays there.
  if (from === 'withdrawn' || application.consent_withdrawn) throw new AppError('NOT_ALLOWED', 'This candidate has withdrawn, so the stage can no longer change.');
  if (from === to) throw invalidFields({ to: `This candidate is already in ${STAGE_LABELS[to]}.` });

  const stageChangedAt = await repository.setStage(trx, ctx, id, to);
  await repository.insertHistory(trx, ctx, { id, from, to, reason });
  await audit.record(trx, ctx, { action: 'application.stage_changed', entityType: 'application', entityId: id, before: { stage: from }, after: { stage: to } });
  await notifications.notify(trx, ctx, [application.user_id], { type: 'application.stage', title: `Your application for ${application.title}: ${STAGE_LABELS[to]}`, link: `/me/applications/${id}` });
  await events.publish(trx, [{ type: 'application.stage', id, userIds: [application.user_id, ...knownTeam ?? await campaigns.team(trx, ctx, application.campaign_id)] }]);
  if (EMAIL_FOR[to]) await applicationEmails.send(trx, ctx, id, EMAIL_FOR[to], email, to);
  return { stage: to, stageChangedAt };
}

function requireReview({ to, emailConfirmed }) {
  if (REVIEWED_STAGES.includes(to) && !emailConfirmed) throw invalidFields({ emailConfirmed: 'Read the email before you send it.' });
}

export async function move(ctx, id, input) {
  requireReview(input);
  return withTenant(ctx, (trx) => moveOne(trx, ctx, id, input));
}

/** Each application is checked and recorded on its own. One that changed meanwhile is skipped and reported (HR-06.7). */
export async function moveMany(ctx, campaignId, { items, ...input }) {
  requireReview(input);
  return withTenant(ctx, async (trx) => {
    await campaigns.requireVisible(trx, ctx, campaignId);
    const team = await campaigns.team(trx, ctx, campaignId);
    const moved = [];
    const skipped = [];
    // In one order, so two people moving the same rows wait for each other instead of blocking each other.
    for (const { applicationId, expectedStage } of items.toSorted((a, b) => (a.applicationId < b.applicationId ? -1 : 1))) {
      try {
        await moveOne(trx, ctx, applicationId, { ...input, expectedStage }, team);
        moved.push(applicationId);
      } catch (err) {
        // These are thrown before anything is written for this application.
        if (!(err instanceof AppError)) throw err;
        skipped.push({ id: applicationId, code: err.code });
      }
    }
    return { moved, skipped };
  });
}
