# Running ATS Score Finder on a server

For the person who sets up and looks after the server. Everything runs on one Linux server with Docker: `web` (nginx and the app), `api`, `worker` and `postgres`. All data is in one folder, `/srv/ats`.

**On a server that already runs other apps** behind one nginx and with one shared PostgreSQL, use `deploy.ps1` in the root of the project instead. It is described at the end, under "Next to other apps".

## Before you start

- A server in India with 4 CPUs, 8 GB of memory and an encrypted disk of 100 GB, Ubuntu 24.04 with automatic security updates. SSH with keys only. Ports 80 and 443 open to everyone, 22 to your own addresses, nothing else.
- A domain that points to it.
- An SMTP account for our own emails (sign-up, invites, passwords). Set SPF, DKIM and DMARC for the domain, or the emails land in spam.
- A storage bucket somewhere else in India for the backups, set to delete files after 30 days.

```bash
apt install docker.io docker-compose-v2 age rclone certbot curl openssl
```

Copy the project to `/srv/code` (both `backend` and `frontend`; the images are built here). Run everything below as root from `/srv/code/backend/deploy`.

## First day

1. **Make the settings.** This writes new passwords and keys to `/srv/ats/env` and never replaces them.
   ```bash
   ./setup.sh app.example.in
   ```
2. **Get a certificate**, before anything uses port 80.
   ```bash
   certbot certonly --standalone -d app.example.in
   ```
3. **Fill in** `PLATFORM_SMTP_*` in `/srv/ats/env/app.env`.
4. **Make the backup key on your own computer**, not here: `age-keygen -o ats-backup.key`. Two people keep that file. Put the line that starts with `age1` into `/srv/ats/server.env` as `BACKUP_KEY`. Set up `rclone config` and put the bucket in `BACKUP_REMOTE`. `ALERT_URL` can be any address that takes a text by POST, such as an ntfy topic.
5. **Copy `/srv/ats/env` into the password manager.** Without `FIELD_ENCRYPTION_KEYS` every resume and every backup is unreadable, for ever.
6. **Start it.** The first time takes a few minutes.
   ```bash
   ./deploy.sh v1.0.0
   ```
7. **Make the first Platform Owner.** It prints a link that works for one hour.
   ```bash
   bash -c '. ./common.sh; dc run --rm tools node scripts/create-owner.js you@example.in "Your Name"'
   ```
8. **Let the certificate renew itself**, now that nginx answers on port 80. This tries it out first, and nginx reads the new certificate after each renewal.
   ```bash
   certbot reconfigure --cert-name app.example.in --webroot -w /srv/ats/certbot --deploy-hook 'docker exec ats-web-1 nginx -s reload'
   ```
9. **Add the daily work** to `/etc/cron.d/ats`. The times are UTC: 20:00 is 01:30 in India.
   ```
   0 20 * * *   root /srv/code/backend/deploy/backup.sh >> /var/log/ats-backup.log 2>&1
   */5 * * * *  root /srv/code/backend/deploy/ops-check.sh >> /var/log/ats-check.log 2>&1
   ```
10. **Watch it from outside too.** Point an uptime service at `https://app.example.in/api/v1/health`. `ops-check.sh` cannot tell you that the whole server is gone.
11. **Restore a backup once on another server** (below) before real people use it.

## New version

Get the new code into `/srv/code`, then `./deploy.sh v1.0.1`. It builds, makes a backup, updates the database, starts and checks that everything answers. The app is away for a few seconds.

**Going back:** check out the older version and run `./deploy.sh` with its tag. The database keeps its newer shape, which is why a version may only add columns, and remove them one version later. If a new version damaged data, restore the backup it made first.

## Backup and restore

`backup.sh` saves the database and the files, encrypted for the key from step 4, and copies them to the bucket. To put one back, bring both files (`….db.age` and `….files.age`) and the private key to the server:

```bash
./restore.sh /srv/ats/backups/20270101T200000Z ats-backup.key --replace-everything
```

**This replaces everything on that server.** It first checks that both files open. The old files are kept next to the new ones as `/srv/ats/storage.before-…`; delete that folder once you have looked. Delete the private key from the server too. On a fresh server do steps 1 to 6 first, with the **same** `FIELD_ENCRYPTION_KEYS` and `EMAIL_HASH_KEY` as before.

Do this on a spare server every three months and write down how long it took.

## When an alert comes

| It says | Look here |
|---|---|
| the API or the worker does not answer | `docker ps -a`, then `docker logs --tail 100 ats-worker-1` (or `ats-api-1`). `docker restart ats-worker-1` is safe: jobs go on where they stopped |
| more than 10 jobs failed / 100 jobs wait | The worker's log. Failed jobs have already been tried several times |
| the nightly purge failed | The worker's log. It runs again the next night and catches up |
| more than 5 of our own emails failed | The SMTP account: password, limits, sender address |
| more than 2% of the answers are errors | `docker logs --tail 300 ats-api-1 \| grep '"level":50'`. People see a code; it is the `id` in the log |
| the disk is over 80% full | `du -sh /srv/ats/*`. Old images go with `docker image prune -a` |
| the certificate ends within 14 days | `certbot renew` and read what it says |
| the last backup is older than 26 hours | `/var/log/ats-backup.log` |

Every alert is sent once, and once more when all is well again. Logs hold no names, emails or resume text.

## Changing keys and passwords

- **`FIELD_ENCRYPTION_KEYS`**, once a year: put a new `k2:<key>` **in front of** the old one (`openssl rand -base64 32`), run `./deploy.sh` with the current tag, then
  ```bash
  bash -c '. ./common.sh; dc run --rm tools node scripts/rotate-keys.js'
  ```
  Run it a second time. When every number is 0, take the old key out of the file and deploy again. Keep the old key in the password manager as long as there are backups from its time.
- **`SESSION_SECRET`**: any time. Open pages ask people to reload.
- **`EMAIL_HASH_KEY`**: do not change it. It is how the app finds a person again by email, and there is no tool yet that computes the hashes anew.
- **Database passwords**: change the role in PostgreSQL and the address in `/srv/ats/env` together, then deploy.

Never put any of these files into git, a chat or a ticket.

## Next to other apps

`deploy.ps1` runs on the Windows computer of the person who deploys. It builds there, sends the finished app over SSH, and starts it in the folder `DEPLOY_PROJECT_NAME` on the server. The settings come from `backend/.env`; `.env.example` lists them. The keys and the database passwords of the live app are made on the server and never come from `.env`.

| Command | When |
|---|---|
| `.\deploy.ps1 -Setup` | The first time. Needs an empty database. Also makes the logins, the keys and the `SEED_` accounts |
| `.\deploy.ps1` | A new version. It must be on GitHub's main. The database is saved first, and the old version comes back if the new one does not answer |
| `.\deploy.ps1 -EnvOnly` | Only settings changed, such as the mail server |
| `.\deploy.ps1 -Accounts` | Someone lost the password of a `SEED_` account |

- **Right after the first time**, copy `env/` from the server into the password manager. Without `FIELD_ENCRYPTION_KEYS` every resume is unreadable, for ever.
- **Backups:** before each new version the database is saved to `backups/` on the same server, the last five are kept. That does not cover the resume files, and not the loss of the server. Copy both somewhere else before real candidates use it.
- **Logs:** `docker logs --tail 100 ats_system-ats-api-1` (or `…-ats-worker-1`, `…-ats-web-1`).
