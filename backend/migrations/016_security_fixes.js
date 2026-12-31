/** What the security review before launch asked for (12 §8.4). */
const CREATE_SESSION = 'auth.create_session(uuid, text, int, int, inet, text';

/** Exactly what modules/purge/repository.js does, table by table (05 §2). */
const PURGE = `
  grant select on companies, resume_parses to ats_purge;
  grant select, delete on resumes, bulk_upload_items, tasks, notes, stage_history, email_logs, consents, scores, notifications,
    candidate_checks, candidate_profiles, sessions, user_tokens to ats_purge;
  grant select, delete, update (stage) on applications to ats_purge; -- the update right is only for the row lock
  grant select, update (status, completed_at) on deletion_requests to ats_purge;
  grant select, update (full_name, email, email_hash, phone, user_id, status) on company_candidates to ats_purge;
  grant select, insert, update (before, after, reason, ip) on audit_logs to ats_purge;
  grant select (id, email), update (email, full_name, password_hash, theme, status) on users to ats_purge;`;

export async function up(knex) {
  await knex.raw(`
    set local role ats_definer;
    drop function ${CREATE_SESSION});
    -- p_password_hash is what a login was checked against. The user row is locked first, so a password that is
    -- changed at the same moment either makes this return null or logs the new session out again.
    create function auth.create_session(p_user uuid, p_token_hash text, p_idle_s int, p_max_s int, p_ip inet, p_agent text, p_password_hash text)
    returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
    declare v_id uuid;
    begin
      update users set last_login_at = now() where id = p_user and (p_password_hash is null or password_hash = p_password_hash);
      if not found then return null; end if;
      insert into sessions (user_id, token_hash, idle_expires_at, expires_at, ip, user_agent)
      values (p_user, p_token_hash, now() + make_interval(secs => p_idle_s), now() + make_interval(secs => p_max_s), p_ip, p_agent)
      returning id into v_id;
      return v_id;
    end $$;

    -- Looks at a link without using it, so the password can be checked first.
    create function auth.read_token_password(p_token_hash text, p_purpose text)
    returns table (state text, password_hash text)
    language sql stable security definer set search_path = public, pg_temp as $$
      select case when t.used_at is not null then 'used' when t.expires_at <= now() then 'expired' else 'ok' end, u.password_hash
      from user_tokens t join users u on u.id = t.user_id
      where t.token_hash = p_token_hash and t.purpose = p_purpose
    $$;
    revoke execute on function ${CREATE_SESSION}, text), auth.read_token_password(text, text) from public;
    grant execute on function ${CREATE_SESSION}, text), auth.read_token_password(text, text) to ats_app;
    reset role;

    -- The purge skips row-level security, so it may touch only what it erases. A new table has to be granted on purpose.
    alter default privileges in schema public revoke select, update, delete on tables from ats_purge;
    revoke all on all tables in schema public from ats_purge;
    ${PURGE}
  `);
}

export async function down(knex) {
  await knex.raw(`
    alter default privileges in schema public grant select, update, delete on tables to ats_purge;
    grant select, update, delete on all tables in schema public to ats_purge;

    set local role ats_definer;
    drop function auth.read_token_password(text, text), ${CREATE_SESSION}, text);
    create function auth.create_session(p_user uuid, p_token_hash text, p_idle_s int, p_max_s int, p_ip inet, p_agent text)
    returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
    declare v_id uuid;
    begin
      insert into sessions (user_id, token_hash, idle_expires_at, expires_at, ip, user_agent)
      values (p_user, p_token_hash, now() + make_interval(secs => p_idle_s), now() + make_interval(secs => p_max_s), p_ip, p_agent)
      returning id into v_id;
      update users set last_login_at = now() where id = p_user;
      return v_id;
    end $$;
    revoke execute on function ${CREATE_SESSION}) from public;
    grant execute on function ${CREATE_SESSION}) to ats_app;
    reset role;
  `);
}
