#!/bin/bash
# Every 5 minutes from cron. Says something only when the list of problems changes.
. "$(dirname "$0")/common.sh"
set +e
problems=()
bad() { problems+=("$1"); }
number() { [[ "$1" =~ ^[0-9]+$ ]] && echo "$1" || echo 0; }

curl -fsS -m 10 ${CURL_EXTRA:-} "https://$DOMAIN${HTTPS_PORT:+:$HTTPS_PORT}/api/v1/health/worker" >/dev/null 2>&1 || bad "the API or the worker does not answer"
if counts=$(sql -d ats -F ' ' -c "select
    (select count(*) from pgboss.job where state = 'failed' and completed_on > now() - interval '1 hour'),
    (select count(*) from pgboss.job where state = 'failed' and name = 'privacy.purge' and completed_on > now() - interval '1 day'),
    (select count(*) from pgboss.job where state = 'created' and start_after < now() - interval '15 minutes'),
    (select count(*) from email_logs where company_id is null and status = 'failed' and created_at > now() - interval '1 day')" 2>/dev/null); then
  read -r failed purge waiting mail <<< "$counts"
  (( failed > 10 )) && bad "more than 10 jobs failed in an hour"
  (( purge > 0 )) && bad "the nightly purge failed"
  (( waiting > 100 )) && bad "more than 100 jobs wait for over 15 minutes"
  (( mail > 5 )) && bad "more than 5 of our own emails failed today"
else
  bad "the database does not answer"
fi
read -r all errors <<< "$(dc logs --no-log-prefix --since 5m web 2>/dev/null | awk '$5 ~ /^[1-5][0-9][0-9]$/ { n++; if ($5 >= 500) e++ } END { print n + 0, e + 0 }')"
(( all >= 50 && errors * 50 > all )) && bad "more than 2% of the answers are errors"
(( $(number "$(df --output=pcent "$DATA" | tr -dc 0-9)") > 80 )) && bad "the disk is over 80% full"
openssl x509 -checkend $((14 * 86400)) -noout -in "${CERTS:-/etc/letsencrypt}/live/$DOMAIN/fullchain.pem" >/dev/null 2>&1 || bad "the certificate ends within 14 days"
(( $(date +%s) - $(number "$(cat "$DATA/backups/last" 2>/dev/null)") > 26 * 3600 )) && bad "the last backup is older than 26 hours"

now=$(IFS=';'; echo "${problems[*]}")
[ "$now" = "$(cat "$DATA/ops-check.last" 2>/dev/null)" ] && exit 0
echo "$now" > "$DATA/ops-check.last"
alert "${now:-everything is fine again}"
