#!/bin/bash
# Puts a backup back. EVERYTHING in the database and the storage folder of this server is replaced.
# Usage: ./restore.sh <folder>/<time, like 20270101T200000Z> <age private key file> --replace-everything
. "$(dirname "$0")/common.sh"
from="${1:?Usage: restore.sh <folder>/<time> <key file> --replace-everything}"
key="${2:?The age private key file is missing}"
[ "${3:-}" = --replace-everything ] || { echo "This erases the database and the files on $DOMAIN. Add --replace-everything to go on." >&2; exit 1; }
# Both files must open before anything is erased.
for part in db files; do age -d -i "$key" "$from.$part.age" > /dev/null; done
start=$(date +%s)
dc stop web api worker
dc up -d --wait postgres
sql -d postgres -c 'drop database if exists ats with (force)' -c 'create database ats owner ats_owner' -c 'revoke connect on database ats from public' -c 'grant connect on database ats to ats_app, ats_purge'
age -d -i "$key" "$from.db.age" | dc exec -T postgres pg_restore -U postgres -d ats --exit-on-error
# The old files wait next to the new ones until someone has looked.
old="$DATA/storage.before-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir "$old"
find "$DATA/storage" -mindepth 1 -maxdepth 1 -exec mv -t "$old" {} +
age -d -i "$key" "$from.files.age" | tar -C "$DATA/storage" -xf -
dc run --rm tools
dc up -d --wait
./smoke.sh
echo "Restored in $(( $(date +%s) - start )) seconds. Log in, open a resume, then delete $old."
