// Everything here runs as ats_purge, past row-level security. Each query names exactly what it may touch.
const rows = async (trx, sql, bindings = []) => (await trx.raw(sql, bindings)).rows;
const keysOf = (list) => list.map((r) => r.storage_key);

export const dueApplications = (trx, limit) => rows(trx, `
  select a.id, a.company_id, a.company_candidate_id from applications a join companies co on co.id = a.company_id
  where (a.stage in ('rejected', 'withdrawn') and a.stage_changed_at < now() - make_interval(months => co.retention_months))
     or exists (select 1 from deletion_requests d where d.company_candidate_id = a.company_candidate_id and d.status = 'hidden' and d.purge_after <= now())
  order by a.id limit ? for update of a`, [limit]);

/** A file is only taken when nothing else still uses it. @returns the keys of the files to remove */
const eraseResumes = async (trx, ids) => keysOf(await rows(trx, `
  delete from resumes r where r.id = any(?) and not exists (select 1 from applications a where a.resume_id = r.id)
    and not exists (select 1 from bulk_upload_items i where i.resume_id = r.id) returning storage_key`, [ids]));

export async function eraseApplications(trx, ids) {
  // The last part finds a resume that a newer one replaced: only its old scores still point to it.
  const resumes = await rows(trx, `select resume_id from applications where id = any(:ids) and resume_id is not null
    union select resume_id from bulk_upload_items where (application_id = any(:ids) or duplicate_of_application_id = any(:ids)) and resume_id is not null
    union select p.resume_id from scores s join resume_parses p on p.id = s.parse_id where s.application_id = any(:ids)`, { ids });
  // The log keeps that something happened, and no longer what.
  await trx.raw(`update audit_logs set before = null, after = null, reason = null, ip = null where entity_id = any(:ids)
    or entity_id in (select id from notes where application_id = any(:ids) union select id from tasks where application_id = any(:ids))`, { ids });
  await trx.raw(`delete from notifications n using unnest(?::uuid[]) as gone(id) where n.link like '/app/applications/' || gone.id || '%'`, [ids]);
  for (const table of ['tasks', 'notes', 'stage_history', 'email_logs', 'consents', 'scores']) await trx(table).whereIn('application_id', ids).del();
  await trx('bulk_upload_items').whereIn('application_id', ids).orWhereIn('duplicate_of_application_id', ids).del();
  await trx('applications').whereIn('id', ids).del();
  return eraseResumes(trx, resumes.map((r) => r.resume_id));
}

/** Someone with no application left in a company is nobody there any more. */
export const forgetPeople = (trx, ids) => trx.raw(`
  update company_candidates cc set full_name = 'Deleted candidate', email = null, email_hash = null, phone = null, user_id = null, status = 'deleted'
  where cc.id = any(?) and not exists (select 1 from applications a where a.company_candidate_id = cc.id)`, [ids]);

export async function finishCompanyRequests(trx) {
  const done = await rows(trx, `update deletion_requests d set status = 'purged', completed_at = now()
    where d.status = 'hidden' and d.company_candidate_id is not null and d.purge_after <= now()
      and not exists (select 1 from applications a where a.company_candidate_id = d.company_candidate_id) returning company_candidate_id`);
  await forgetPeople(trx, done.map((d) => d.company_candidate_id));
}

/** Accounts whose time is over, once every company's part is gone. */
export const dueAccounts = (trx, limit) => rows(trx, `
  select u.id, u.email from users u join deletion_requests d on d.user_id = u.id
  where d.company_candidate_id is null and d.status = 'hidden' and d.purge_after <= now()
    and not exists (select 1 from deletion_requests o where o.user_id = u.id and o.company_candidate_id is not null and o.status = 'hidden')
  order by u.id limit ? for update of u`, [limit]);

/** The empty user row stays: stage history and the audit log of other records point to it. */
export async function eraseAccount(trx, id, recipientHash) {
  await trx('candidate_checks').where({ user_id: id }).del();
  await trx('candidate_profiles').where({ user_id: id }).del();
  const keys = keysOf(await trx('resumes').where({ owner_user_id: id }).del(['storage_key']));
  for (const table of ['consents', 'sessions', 'user_tokens', 'notifications']) await trx(table).where({ user_id: id }).del();
  await trx('email_logs').where({ recipient_hash: recipientHash }).whereNull('company_id').del();
  await trx('company_candidates').where({ user_id: id }).update({ user_id: null });
  await trx('audit_logs').where({ entity_id: id }).orWhere({ actor_id: id }).update({ ip: null, before: null, after: null });
  await trx('users').where({ id }).update({ email: `deleted+${id}@invalid`, full_name: null, password_hash: null, theme: null, status: 'deleted' });
  await trx('deletion_requests').where({ user_id: id, status: 'hidden' }).update({ status: 'purged', completed_at: trx.fn.now() });
  return keys;
}

/** Files HR uploaded and never dealt with. */
export async function eraseOldBulkItems(trx, limit) {
  const gone = await rows(trx, `delete from bulk_upload_items where id in (
    select id from bulk_upload_items where application_id is null and created_at < now() - interval '90 days' order by id limit ?) returning resume_id`, [limit]);
  return { count: gone.length, keys: await eraseResumes(trx, gone.map((i) => i.resume_id).filter(Boolean)) };
}

export async function eraseLeftovers(trx) {
  await trx.raw(`delete from sessions where least(expires_at, idle_expires_at, revoked_at) < now() - interval '30 days'`);
  await trx.raw(`delete from user_tokens where least(expires_at, used_at) < now() - interval '30 days'`);
  await trx.raw(`delete from notifications where created_at < now() - interval '180 days'`);
}

export const record = (trx, { companyId, action, after }) => trx('audit_logs').insert({ company_id: companyId, actor_role: 'system', action, entity_type: 'company', entity_id: companyId, after });
