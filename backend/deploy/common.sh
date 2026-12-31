# Sourced by the other scripts. Settings that are not secret live in $DATA/server.env, written by setup.sh.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
export DATA="${DATA:-/srv/ats}"
set -a; . "$DATA/server.env"; set +a
dc() { docker compose -f docker-compose.prod.yml ${COMPOSE_EXTRA:+-f "$COMPOSE_EXTRA"} "$@"; }
sql() { dc exec -T postgres psql -U postgres -v ON_ERROR_STOP=1 -At "$@"; }
# No names, emails or resume text in here: this leaves the server.
alert() { echo "ALERT: $1" >&2; [ -z "${ALERT_URL:-}" ] || curl -fsS -m 10 -H 'Content-Type: text/plain' --data-binary "ATS $DOMAIN: $1" "$ALERT_URL" >/dev/null || echo "The alert could not be sent" >&2; }
