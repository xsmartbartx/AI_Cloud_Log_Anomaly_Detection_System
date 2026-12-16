#!/bin/sh
# Hourly: pull every organization's plan from NEXORA Core, so a push missed while Linegist was down heals by
# itself. Runs inside the app container so the secret never appears on a command line.
# crontab:  17 * * * *  /opt/linegist/deploy/oci/sync-plans.sh >> /var/log/linegist-sync-plans.log 2>&1
cd "$(dirname "$0")" || exit 1
docker compose exec -T app node -e "
fetch('http://127.0.0.1:3000/api/cron/sync-plans', { headers: { authorization: 'Bearer ' + process.env.CRON_SECRET } })
  .then(async (r) => { console.log(new Date().toISOString(), r.status, await r.text()); process.exit(r.ok ? 0 : 1); })
  .catch((e) => { console.error(new Date().toISOString(), e.message); process.exit(1); });
"
