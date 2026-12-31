#!/bin/bash
# Is it alive from the outside? Usage: ./smoke.sh
. "$(dirname "$0")/common.sh"
base="https://$DOMAIN${HTTPS_PORT:+:$HTTPS_PORT}"
get() { curl -fsS -m 10 ${CURL_EXTRA:-} "$@"; }
get "$base/" | grep -q '<div id="root">'
get "$base/api/v1/health" | grep -q '"db":"ok"'
get "$base/api/v1/public/campaigns" | grep -q '"items"'
# The worker beats once a minute, and right after its start.
for _ in 1 2 3 4 5 6 7 8 9 10; do get "$base/api/v1/health/worker" 2>/dev/null | grep -q '"worker":"ok"' && { echo "Smoke test passed"; exit 0; }; sleep 3; done
echo "The worker does not answer" >&2; exit 1
