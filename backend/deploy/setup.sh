#!/bin/bash
# Once per server: folders, passwords and keys. Usage: DATA=/srv/ats ./setup.sh app.example.in
# Never replaces a file that exists: new keys would make every stored resume unreadable.
set -euo pipefail
umask 077
domain="${1:?Usage: setup.sh <domain>}"
data="${DATA:-/srv/ats}"
[ ! -e "$data/env" ] || { echo "$data/env already exists, nothing changed" >&2; exit 1; }
mkdir -p "$data"/{env,backups,certbot,storage}
chmod 755 "$data/certbot"
key() { openssl rand -base64 32; }
password() { openssl rand -hex 24; }
owner=$(password) app=$(password) purge=$(password)
cat > "$data/env/postgres.env" <<END
POSTGRES_PASSWORD=$(password)
OWNER_PASSWORD=$owner
APP_PASSWORD=$app
PURGE_PASSWORD=$purge
END
cat > "$data/env/app.env" <<END
NODE_ENV=production
LOG_LEVEL=info
APP_URL=https://$domain
API_PORT=3000
DATABASE_URL=postgres://ats_app:$app@postgres:5432/ats
FIELD_ENCRYPTION_KEYS=k1:$(key)
EMAIL_HASH_KEY=$(key)
SESSION_SECRET=$(key)
STORAGE_PATH=/storage
PLATFORM_SMTP_HOST=
PLATFORM_SMTP_PORT=587
PLATFORM_SMTP_USER=
PLATFORM_SMTP_PASSWORD=
PLATFORM_MAIL_FROM=ATS Score Finder <no-reply@$domain>
END
echo "DATABASE_PURGE_URL=postgres://ats_purge:$purge@postgres:5432/ats" > "$data/env/worker.env"
echo "DATABASE_MIGRATION_URL=postgres://ats_owner:$owner@postgres:5432/ats" > "$data/env/tools.env"
cat > "$data/server.env" <<END
DOMAIN=$domain
# The version that runs. deploy.sh writes it.
TAG=
# Backups are locked with this age public key. Its private half never touches this server.
BACKUP_KEY=
# Where rclone copies them, like offsite:ats-backups. Another place than this server, same country.
BACKUP_REMOTE=
# Gets a short text when something is wrong.
ALERT_URL=
END
# The user inside the containers.
chown -R 1000:1000 "$data/storage" 2>/dev/null || echo "Run as root, or give $data/storage to user 1000 yourself" >&2
echo "Now fill in PLATFORM_SMTP_* in $data/env/app.env and the last three lines of $data/server.env."
echo "Then copy $data/env into the password manager. Without FIELD_ENCRYPTION_KEYS every resume and backup is unreadable."
