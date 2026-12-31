/**
 * Everything that must work before a user is known, or that touches credentials (05 §11.4).
 * SECURITY DEFINER, owned by ats_definer, one job each, no dynamic SQL. The app role cannot read
 * password hashes, sessions or tokens any other way.
 */
const PATH = `set search_path = public, pg_temp`;

export async function up(knex) {
  await knex.raw(`
    create function auth.find_login(p_email text)
    returns table (user_id uuid, password_hash text, user_status text, verified boolean, role text,
                   company_id uuid, member_status text, company_status text)
    language sql stable security definer ${PATH} as $$
      select u.id, u.password_hash, u.status, u.email_verified_at is not null,
             case when u.is_platform_owner then 'platform_owner' else coalesce(m.role, 'candidate') end,
             m.company_id, m.status, c.status
      from users u
      left join company_members m on m.user_id = u.id
      left join companies c on c.id = m.company_id
      where lower(u.email) = lower(p_email)
    $$;

    -- Checked on every request, so a deactivation or suspension takes effect at once.
    create function auth.session_lookup(p_token_hash text)
    returns table (session_id uuid, user_id uuid, role text, company_id uuid, verified boolean, last_seen_at timestamptz)
    language sql stable security definer ${PATH} as $$
      select s.id, u.id,
             case when u.is_platform_owner then 'platform_owner' else coalesce(m.role, 'candidate') end,
             m.company_id, u.email_verified_at is not null, s.last_seen_at
      from sessions s
      join users u on u.id = s.user_id
      left join company_members m on m.user_id = u.id
      left join companies c on c.id = m.company_id
      where s.token_hash = p_token_hash and s.revoked_at is null
        and s.expires_at > now() and s.idle_expires_at > now()
        and u.status = 'active'
        and (m.id is null or (m.status = 'active' and c.status = 'active'))
    $$;

    create function auth.create_session(p_user uuid, p_token_hash text, p_idle_s int, p_max_s int, p_ip inet, p_agent text)
    returns uuid language plpgsql security definer ${PATH} as $$
    declare v_id uuid;
    begin
      insert into sessions (user_id, token_hash, idle_expires_at, expires_at, ip, user_agent)
      values (p_user, p_token_hash, now() + make_interval(secs => p_idle_s), now() + make_interval(secs => p_max_s), p_ip, p_agent)
      returning id into v_id;
      update users set last_login_at = now() where id = p_user;
      return v_id;
    end $$;

    create function auth.touch_session(p_session uuid, p_idle_s int) returns void
    language sql security definer ${PATH} as $$
      update sessions set last_seen_at = now(), idle_expires_at = now() + make_interval(secs => p_idle_s)
      where id = p_session and revoked_at is null
    $$;

    create function auth.revoke_session(p_session uuid) returns void
    language sql security definer ${PATH} as $$
      update sessions set revoked_at = now() where id = p_session and revoked_at is null
    $$;

    create function auth.revoke_sessions(p_user uuid) returns void
    language sql security definer ${PATH} as $$
      update sessions set revoked_at = now() where user_id = p_user and revoked_at is null
    $$;

    -- False when the email already has an account. The API answers both cases the same way.
    create function auth.signup_candidate(p_id uuid, p_email text, p_name text, p_password_hash text)
    returns boolean language plpgsql security definer ${PATH} as $$
    begin
      insert into users (id, email, password_hash) values (p_id, lower(p_email), p_password_hash)
      on conflict (lower(email)) do nothing;
      if not found then return false; end if;
      insert into candidate_profiles (user_id, full_name) values (p_id, p_name);
      insert into consents (user_id, purpose, notice_version, given_at)
      select p_id, 'platform_terms', value->>'value', now()
      from settings where company_id is null and setting_key = 'notice_version';
      if not found then raise exception 'notice_version setting is missing, run the seed'; end if;
      return true;
    end $$;

    -- A new link replaces older ones of the same kind.
    create function auth.issue_token(p_user uuid, p_purpose text, p_token_hash text, p_ttl_s int) returns void
    language sql security definer ${PATH} as $$
      update user_tokens set expires_at = now()
      where user_id = p_user and purpose = p_purpose and used_at is null and expires_at > now();
      insert into user_tokens (user_id, purpose, token_hash, expires_at)
      values (p_user, p_purpose, p_token_hash, now() + make_interval(secs => p_ttl_s));
    $$;

    -- Internal: not granted to the app. state is ok, used, expired or invalid.
    create function auth.consume_token(p_token_hash text, p_purpose text, out state text, out user_id uuid)
    language plpgsql security definer ${PATH} as $$
    begin
      update user_tokens t set used_at = now()
      where t.token_hash = p_token_hash and t.purpose = p_purpose and t.used_at is null and t.expires_at > now()
      returning t.user_id into user_id;
      if found then state := 'ok'; return; end if;
      select case when t.used_at is not null then 'used' else 'expired' end into state
      from user_tokens t where t.token_hash = p_token_hash and t.purpose = p_purpose;
      state := coalesce(state, 'invalid');
    end $$;

    create function auth.verify_email(p_token_hash text, out state text, out user_id uuid)
    language plpgsql security definer ${PATH} as $$
    begin
      select t.state, t.user_id into state, user_id from auth.consume_token(p_token_hash, 'verify_email') t;
      if state = 'ok' then
        update users u set email_verified_at = coalesce(u.email_verified_at, now()) where u.id = verify_email.user_id;
      end if;
    end $$;

    -- The link was sent to the address, so using it also proves the address.
    create function auth.reset_password(p_token_hash text, p_password_hash text, out state text, out user_id uuid)
    language plpgsql security definer ${PATH} as $$
    begin
      select t.state, t.user_id into state, user_id from auth.consume_token(p_token_hash, 'reset_password') t;
      if state = 'ok' then
        update users u set password_hash = p_password_hash, email_verified_at = coalesce(u.email_verified_at, now())
        where u.id = reset_password.user_id;
        perform auth.revoke_sessions(user_id);
      end if;
    end $$;

    create function auth.read_invite(p_token_hash text)
    returns table (state text, company_name text, role text, full_name text)
    language sql stable security definer ${PATH} as $$
      select case when t.used_at is not null then 'used'
                  when t.expires_at <= now() then 'expired'
                  when m.status <> 'invited' or c.status <> 'active' then 'invalid'
                  else 'ok' end,
             c.name, m.role, u.full_name
      from user_tokens t
      join users u on u.id = t.user_id
      join company_members m on m.user_id = u.id
      join companies c on c.id = m.company_id
      where t.token_hash = p_token_hash and t.purpose = 'invite'
    $$;

    create function auth.accept_invite(p_token_hash text, p_password_hash text, p_name text, out state text, out user_id uuid)
    language plpgsql security definer ${PATH} as $$
    begin
      select i.state into state from auth.read_invite(p_token_hash) i;
      state := coalesce(state, 'invalid');
      if state <> 'ok' then return; end if;
      select t.state, t.user_id into state, user_id from auth.consume_token(p_token_hash, 'invite') t;
      if state <> 'ok' then return; end if;
      update users u set password_hash = p_password_hash, full_name = p_name, email_verified_at = now()
      where u.id = accept_invite.user_id;
      update company_members m set status = 'active' where m.user_id = accept_invite.user_id;
    end $$;
  `);

  const { rows } = await knex.raw(
    `select p.oid::regprocedure::text as signature, p.proname as name
     from pg_proc p where p.pronamespace = 'auth'::regnamespace`);
  for (const { signature, name } of rows) {
    await knex.raw(`revoke execute on function ${signature} from public`);
    if (name !== 'consume_token') await knex.raw(`grant execute on function ${signature} to ats_app`);
    await knex.raw(`alter function ${signature} owner to ats_definer`);
  }
}

export async function down(knex) {
  // ats_owner owns the schema, so it may drop functions owned by ats_definer.
  const { rows } = await knex.raw(
    `select p.oid::regprocedure::text as signature from pg_proc p where p.pronamespace = 'auth'::regnamespace`);
  for (const { signature } of rows) await knex.raw(`drop function ${signature}`);
}
