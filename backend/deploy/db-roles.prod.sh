#!/bin/bash
# Runs once, when the database is first created. The same roles as db-roles.sql, with the passwords from postgres.env.
set -euo pipefail
: "${OWNER_PASSWORD:?}" "${APP_PASSWORD:?}" "${PURGE_PASSWORD:?}"
psql -v ON_ERROR_STOP=1 -U postgres -d ats -v owner="$OWNER_PASSWORD" -v app="$APP_PASSWORD" -v purge="$PURGE_PASSWORD" <<'SQL'
create role ats_owner   login password :'owner';
create role ats_app     login password :'app';
create role ats_purge   login password :'purge' bypassrls;
create role ats_definer nologin bypassrls;
grant ats_definer to ats_owner with inherit false, set true;
alter database ats owner to ats_owner;
revoke connect on database ats from public;
grant connect on database ats to ats_app, ats_purge;
SQL
