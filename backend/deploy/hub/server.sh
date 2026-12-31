#!/bin/bash
# The part of deploy.ps1 that runs on the server, in the folder of the app. Not meant to be started by hand.
#   server.sh setup            once: database logins and keys. Changes nothing when they exist.
#   server.sh start <tag>      updates the database, starts this version, checks it, goes back if it does not answer
#   server.sh restart          the same version again, with new settings
set -euo pipefail
umask 077
cd "$(dirname "$0")"
set -a; . ./server.env; set +a   # PORT, DB_CONTAINER, DB_NETWORK, DB_NAME. Nothing secret.
trap '[ $? = 0 ] || rm -f env/accounts.env' EXIT   # passwords do not stay behind when something fails
running=$(cat current 2>/dev/null || true)
dc() { docker compose "$@"; }
# The administrator of the shared database. Used for the setup and for backups only.
admin() { docker exec -i "$DB_CONTAINER" sh -c "$1 -U \"\$POSTGRES_USER\" $2"; }
password() { openssl rand -hex 24; }
key() { openssl rand -base64 32; }

setup() {
  if [ -f env/keys.env ]; then echo "Setup was done before, nothing changed"; return; fi
  [ -z "$(admin 'psql -At' "-d postgres -c \"select rolname from pg_roles where rolname in ('ats_owner','ats_app','ats_purge','ats_definer')\"")" ] ||
    { echo "The database logins exist, but env/keys.env is missing here. Put the saved copy of the env folder back." >&2; exit 1; }
  [ "$(admin 'psql -At' "-d $DB_NAME -c \"select count(*) from pg_tables where schemaname not in ('pg_catalog','information_schema')\"")" = 0 ] ||
    { echo "$DB_NAME is not empty. This setup is for an empty database only." >&2; exit 1; }
  owner=$(password) app=$(password) purge=$(password)
  mkdir -p env.new backups
  local at="$DB_CONTAINER:5432/$DB_NAME"
  cat > env.new/keys.env <<END
DATABASE_URL=postgres://ats_app:$app@$at
FIELD_ENCRYPTION_KEYS=k1:$(key)
EMAIL_HASH_KEY=$(key)
SESSION_SECRET=$(key)
END
  echo "DATABASE_PURGE_URL=postgres://ats_purge:$purge@$at" > env.new/purge.env
  echo "DATABASE_MIGRATION_URL=postgres://ats_owner:$owner@$at" > env.new/owner.env
  # The same logins as in db-roles.prod.sh. They can only open tables in this one database.
  admin 'psql -q -v ON_ERROR_STOP=1 --single-transaction' "-d $DB_NAME" <<SQL
create role ats_owner   login password '$owner';
create role ats_app     login password '$app';
create role ats_purge   login password '$purge' bypassrls;
create role ats_definer nologin bypassrls;
grant ats_definer to ats_owner with inherit false, set true;
alter database "$DB_NAME" owner to ats_owner;
revoke connect on database "$DB_NAME" from public;
grant connect on database "$DB_NAME" to ats_app, ats_purge;
SQL
  mkdir -p env; mv env.new/* env/; rmdir env.new
  echo "Database logins and keys made"
}

backup() {
  mkdir -p backups
  admin 'pg_dump -Fc' "-d $DB_NAME" > "backups/$(date -u +%Y%m%dT%H%M%SZ).dump"
  ls -1t backups/*.dump | tail -n +6 | xargs -r rm --
}

healthy() {
  local base="http://127.0.0.1:$PORT"
  for _ in $(seq 1 30); do
    if curl -fsS -m 5 "$base/api/v1/health" 2>/dev/null | grep -q '"db":"ok"' &&
       curl -fsS -m 5 "$base/api/v1/health/worker" 2>/dev/null | grep -q '"worker":"ok"' &&
       curl -fsS -m 5 "$base/" 2>/dev/null | grep -q '<div id="root">'; then return 0; fi
    sleep 2
  done
  return 1
}

start() {
  export TAG="$1"
  [ -f env/keys.env ] || { echo "Not set up yet. The first time, run: .\\deploy.ps1 -Setup" >&2; exit 1; }
  trap 'rm -f env/accounts.env' EXIT
  if [ -n "$running" ]; then backup; echo "Database backed up"; fi
  dc run --rm tools
  # The reference data: skills, job titles, first settings. It adds what is missing and changes nothing else.
  dc run --rm tools node seeds/index.js
  if [ -f env/accounts.env ]; then dc run --rm tools node scripts/create-accounts.js; rm -f env/accounts.env; fi
  dc up -d --remove-orphans
  if healthy; then
    echo "$TAG" > current
    # Keeps this version and the one before it.
    docker images --format '{{.Repository}}:{{.Tag}}' | grep -E '^ats-(app|web):' | grep -vE ":($TAG|${running:-$TAG})\$" | xargs -r docker rmi >/dev/null || true
    echo "$TAG runs"
    return
  fi
  echo "$TAG does not answer:" >&2; dc ps -a >&2; dc logs --tail 40 >&2
  if [ -n "$running" ] && [ "$running" != "$TAG" ]; then TAG="$running" dc up -d; echo "Went back to $running" >&2; else dc down; fi
  exit 1
}

case "${1:-}" in
  setup) setup ;;
  start) start "${2:?which version}" ;;
  restart) [ -n "$running" ] || { echo "Nothing runs yet" >&2; exit 1; }; TAG="$running" dc up -d --force-recreate
    healthy || { echo "$running does not answer with the new settings:" >&2; TAG="$running" dc logs --tail 40 >&2; exit 1; }
    echo "$running runs with the new settings" ;;
  *) echo "Usage: server.sh setup | start <tag> | restart" >&2; exit 1 ;;
esac
