#!/bin/bash
# Builds what is checked out here and starts it. Usage: ./deploy.sh <tag, like v1.0.0>
. "$(dirname "$0")/common.sh"
export TAG="${1:?Usage: deploy.sh <tag>}"
previous=$(sed -n 's/^TAG=//p' "$DATA/server.env")
dc build api web
# A backup first, except on the first day.
[ -z "$previous" ] || TAG="$previous" ./backup.sh
dc up -d --wait postgres
dc run --rm tools
# The reference data: skills, job titles, first settings. It adds what is missing and changes nothing else.
dc run --rm tools node seeds/index.js
dc up -d --wait
sed -i "s/^TAG=.*/TAG=$TAG/" "$DATA/server.env"
./smoke.sh || { alert "smoke test failed after deploying $TAG (before: ${previous:-nothing})"; exit 1; }
echo "$TAG runs. Go back with: ./deploy.sh ${previous:-<older tag>} from a checkout of that version."
