# ATS Score Finder

Two independent projects. Each has its own packages, `.env` and scripts.

| Folder | What it is |
|---|---|
| [backend/](backend/) | API and worker: Node, Express, PostgreSQL |
| [frontend/](frontend/) | Web app: React, Vite |

## Run it

Needs Node 22.22 or newer (below 25) and Docker.

```bash
cd backend
npm install
npm run env        # creates .env with fresh keys
npm run db:up      # PostgreSQL and Mailpit
npm run migrate
npm run seed       # test people, password: password-for-dev
npm run dev        # API and worker
npm run seed:demo  # optional, in another terminal while dev runs: three jobs and eleven applicants
```

```bash
cd frontend        # in a second terminal
npm install
cp .env.example .env
npm run dev
```

Open the address Vite prints and log in as `asha@acme.test` (HR), `sanjay@acme.test` (SuperAdmin), `pooja@platform.test` (Platform Owner) or `rahul@example.com` (candidate). Emails arrive in Mailpit at http://localhost:8025. Every UI component is at `/dev/components`.

If a port is taken, change it in both `.env` files: `WEB_PORT` must match `APP_URL`, and `API_URL` must match `API_PORT`.

## Test it

```bash
cd backend && npm test      # rules, unit, integration, isolation
cd frontend && npm test     # colours, contrast, browser tests (install the browser once: npx playwright install chromium)
```

## How the backend is layered

`routes → controller → service → repository → database`. Each module in `backend/src/modules/` has these files, and `npm run check` fails if one skips a layer. Company data is separated twice: by a filter in every repository and by row-level security in PostgreSQL.

```
backend/                      frontend/
  src/                          src/
    modules/   one per feature    features/    one per feature
    middleware/                   components/  shared building blocks
    db/ lib/ config/ constants/   api/         the only code that calls the server
    jobs/ email/                  app/         routes, guards, layouts
    app.js server.js worker.js    themes/      the only place with colours
  migrations/ seeds/              styles/ lib/
  tests/ scripts/ deploy/       e2e/ scripts/ public/
```
