#!/bin/bash
# Daily from cron, and before every deploy. The database first and the files after it, so every file the database knows is in it.
. "$(dirname "$0")/common.sh"
: "${BACKUP_KEY:?Set BACKUP_KEY in $DATA/server.env}"
umask 077
trap 'alert "backup failed"' ERR
at=$(date -u +%Y%m%dT%H%M%SZ)
dir="$DATA/backups"
mkdir -p "$dir"
dc exec -T postgres pg_dump -U postgres -Fc ats | age -r "$BACKUP_KEY" > "$dir/$at.db.age.part"
# Files come and go while tar reads. It says so with 1, and only 2 is an error.
{ tar -C "$DATA/storage" --exclude=./incoming -cf - . || [ $? -eq 1 ]; } | age -r "$BACKUP_KEY" > "$dir/$at.files.age.part"
for part in db files; do mv "$dir/$at.$part.age.part" "$dir/$at.$part.age"; done
if [ -n "${BACKUP_REMOTE:-}" ]; then
  rclone copy "$dir" "$BACKUP_REMOTE" --include "$at.*.age"
  # The rest is kept there for 30 days: a lifecycle rule of the bucket.
  find "$dir" -name '*.age*' -mtime +2 -delete
else
  echo "BACKUP_REMOTE is empty: this backup exists only on this server" >&2
  find "$dir" -name '*.age*' -mtime +30 -delete
fi
date +%s > "$dir/last"
echo "Backup $at done"
