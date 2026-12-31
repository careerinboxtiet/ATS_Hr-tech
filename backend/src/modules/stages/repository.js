import { inCompany } from '#src/db/tenant.js';

export const lock = (trx, ctx, id) =>
  inCompany(trx('applications as a').join('campaigns as c', 'c.id', 'a.campaign_id').join('company_candidates as cc', 'cc.id', 'a.company_candidate_id'), ctx, 'a.company_id').where('a.id', id).forUpdate('a')
    .first('a.id', 'a.stage', 'a.campaign_id', 'c.title', 'cc.user_id', trx.raw('exists (select 1 from consents k where k.application_id = a.id and k.withdrawn_at is not null) as consent_withdrawn'));
export const lastMove = (trx, id) =>
  trx('stage_history as h').leftJoin('users as u', 'u.id', 'h.moved_by').where('h.application_id', id).orderBy('h.moved_at', 'desc').first('u.full_name', 'h.moved_at');
export const setStage = (trx, ctx, id, stage) =>
  inCompany(trx('applications'), ctx).where({ id }).update({ stage, stage_changed_at: trx.raw('clock_timestamp()') }).returning('stage_changed_at').then(([r]) => r.stage_changed_at);
export const insertHistory = (trx, ctx, { id, from, to, reason }) =>
  trx('stage_history').insert({ company_id: ctx.companyId, application_id: id, from_stage: from, to_stage: to, moved_by: ctx.userId, reason: reason || null });
