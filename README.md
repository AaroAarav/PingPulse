# PingPulse

[![CI](https://github.com/AaroAarav/PingPulse/actions/workflows/ci.yml/badge.svg)](https://github.com/AaroAarav/PingPulse/actions/workflows/ci.yml)

A self-hostable, minimal uptime and latency monitor for websites and HTTP APIs. Add a URL, run scheduled checks automatically, and track current status, latency history, and uptime percentage.

- **Demo Video:** [Watch walkthrough on Google Drive](https://drive.google.com/file/d/1vs1ClXM2yT-29EaZ-yo-ReRFxxyFlI2m/view?usp=sharing)
- **Design Specification:** [DESIGN.md](./DESIGN.md)

## Screenshots

### Dashboard
Overview of all monitors with live 5-second polling, summary KPI cards, status filter pills, 24h uptime percentages, and inline error callouts for failing endpoints.

![PingPulse Dashboard](./docs/Dashboard.png)

### Monitor Detail & Latency Chart
Monitor header with manual "Check now", edit, pause/resume, and delete actions, 5-card uptime/latency stats strip, and a Recharts response-time chart (`24h` / `7d` / `30d`) with custom tooltips.

![GitHub API Monitor Detail](./docs/GithubMonitor.png)

### Failure Markers & Recent Checks
Intermittent failures are preserved as red markers along the baseline of the latency chart and logged in the paginated recent checks table with HTTP status codes and error tags.

![Monitor Detail with Failure Markers](./docs/Checks.png)

![Latency Tooltip and Recent Checks Table](./docs/Checks1.png)

### Authentication
| Sign In | Create Account |
| --- | --- |
| ![Sign In Page](./docs/LogIn.png) | ![Create Account Page](./docs/SignUp.png) |

---

## Features

- **Authentication:** Register, login, logout, and persistent sessions via stateless JWT (`Authorization: Bearer <token>`).
- **Monitor CRUD:** Create, view, edit, and delete HTTP/HTTPS monitors (name, URL, check interval of 1, 5, 10, 30, or 60 minutes; cap of 20 monitors per user; duplicate `(user, url)` rejected with `409`).
- **Pause & Resume:** Toggle any monitor between active and paused; resuming schedules an immediate check on the next tick.
- **Automated Check Engine:** Single master `node-cron` scheduler running every minute, querying due monitors (`isActive && nextCheckAt <= now`) in batches of 10 with overlap protection, `GET` checks with a 10 s deadline, up to 5 manual redirect hops, and 1 retry on network/timeout errors.
- **30-Day History Retention:** `CheckResult` documents automatically expire after 30 days via a MongoDB TTL index.
- **Dashboard:** Summary bar (total, up, down, unknown, paused), status filter, monitor cards with accessible status badges (text + icon + color), 24h uptime %, last checked time / error text, and 5 s background polling.
- **Monitor Detail Page:** Recharts latency line chart with red failure markers, range selector (`24h`, `7d`, `30d`), uptime and latency stats (avg, min, max, total checks), paginated recent checks table, and 30 s background polling.
- **Manual "Check Now":** Trigger an immediate check on any monitor (including paused ones) with a 10-second atomic cooldown.
- **Validation & Security:** Shared client/server validation rules, central error handler with uniform JSON envelopes, SSRF guard on create/update/redirect hops, `helmet`, strict CORS, and rate limiting.
- **Tests & DevOps:** Jest + Supertest + `mongodb-memory-server` + `nock` test suite, multi-stage Dockerfiles, Docker Compose stack, and GitHub Actions CI.

---

## Tech Stack

| Layer | Technology | Why |
| --- | --- | --- |
| Backend | Node.js 20 LTS, Express 4 (ESM) | Minimal, stable, explicit middleware/error flow (`asyncHandler`). |
| Database | MongoDB 7, Mongoose 8 | Document-shaped monitor/result data, compound indexes, built-in 30-day TTL retention. |
| Scheduler | `node-cron` (single master tick) | One job survives restarts and edits with no per-monitor re-registration; MongoDB (`nextCheckAt`) is the schedule. |
| HTTP Client | `axios` | `maxRedirects: 0` enables manual per-hop SSRF checks, `AbortSignal.timeout` deadlines, and stream destruction after headers. |
| Validation | `express-validator` | Readable rule chains with `isString()` guards against NoSQL operator objects. |
| Auth & Security | `jsonwebtoken`, `bcryptjs`, `helmet`, `cors`, `express-rate-limit` | Stateless JWT auth, pure-JS bcrypt (no native Docker build issues), standard security headers and rate limits. |
| Frontend | React 18, React Router 6, Vite, Tailwind CSS 4 | Fast SPA build with utility-first styling via the `@tailwindcss/vite` plugin; small, explainable responsive layouts. |
| Charts | Recharts 2 | React-native responsive line chart with custom tooltips and failure markers. |
| Testing | Jest (ESM), Supertest, `mongodb-memory-server`, `nock` | Real Mongoose/HTTP integration tests against in-memory MongoDB and mocked outbound HTTP without network access. |
| DevOps | Docker, Docker Compose, Nginx, GitHub Actions | Reproducible local stack with healthchecks and automated test/build CI. |

---

## Architecture & Folder Structure

### Component Diagram

```mermaid
flowchart LR
  B[React SPA - Vite] -->|HTTPS JSON + Bearer JWT| API[Express API]
  subgraph Server process
    API --> C[Controllers]
    C --> S[Services]
    S --> M[Mongoose Models]
    SCH[Scheduler - node-cron every 1 min] --> S
    S --> CHK[checker.service]
  end
  M --> DB[(MongoDB)]
  CHK -->|axios, timeout 10s, SSRF guard| T[Target URLs]
  CHK -.->|stretch| D[Discord webhook]
```

Backend dependencies point strictly downward: `routes -> controllers -> services -> models`. Controllers never touch Mongoose directly; services never access `req` or `res`.

### Folder Structure

```text
PingPulse/
├── .github/
│   └── workflows/
│       └── ci.yml
├── DESIGN.md
├── README.md
├── docs/                           # UI screenshots embedded in README.md
├── docker-compose.yml
├── .env.example
├── .gitignore
├── server/
│   ├── Dockerfile
│   ├── .dockerignore
│   ├── .env.example
│   ├── jest.config.js
│   ├── package.json
│   ├── src/
│   │   ├── app.js                  # createApp(overrides) Express factory
│   │   ├── server.js               # DB connect, scheduler start, graceful shutdown
│   │   ├── config/                 # db.js, env.js
│   │   ├── controllers/            # auth.controller.js, monitor.controller.js
│   │   ├── middleware/             # auth.js, errorHandler.js, rateLimiters.js,
│   │   │                           # requestLogger.js, validate.js
│   │   ├── models/                 # User.js, Monitor.js, CheckResult.js
│   │   ├── routes/                 # auth.routes.js, monitor.routes.js
│   │   ├── services/               # auth.service.js, monitor.service.js,
│   │   │                           # checker.service.js, scheduler.service.js,
│   │   │                           # stats.service.js
│   │   ├── utils/                  # ApiError.js, asyncHandler.js, logger.js, ssrfGuard.js
│   │   └── validators/             # auth.validators.js, monitor.validators.js
│   └── tests/                      # setup.js, helpers.js, auth.test.js, monitor.test.js,
│                                   # checker.test.js, ssrfGuard.test.js, scheduler.test.js,
│                                   # stats.test.js, health.test.js, errors.test.js
└── client/
    ├── Dockerfile
    ├── .dockerignore
    ├── .env.example
    ├── nginx.conf
    ├── index.html
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── main.jsx
        ├── styles.css
        ├── api/                    # client.js, auth.js, monitors.js
        ├── context/                # AuthContext.jsx
        ├── hooks/                  # usePolling.js
        ├── utils/                  # chart.js, getErrorMessage.js, validation.js
        ├── pages/                  # Login.jsx, Register.jsx, Dashboard.jsx,
        │                           # MonitorDetail.jsx, NotFound.jsx
        └── components/             # BrandMark, Navbar, ProtectedRoute, SummaryBar,
                                    # StatusFilter, MonitorCard, StatusBadge, MonitorForm,
                                    # Modal, ConfirmDialog, LatencyChart, RangeSelector,
                                    # StatsPanel, RecentChecksTable, Spinner,
                                    # ErrorMessage, EmptyState (.jsx)
```

---

## Getting Started

### Option 1: Docker Compose (Recommended)

Requires Docker Desktop (or Docker Engine + Docker Compose).

```bash
cp .env.example .env
# Edit .env and set JWT_SECRET to a random string of at least 32 characters
docker compose up --build
```

- **App:** `http://localhost:5173`
- **API:** `http://localhost:5000/api`
- **Health check:** `http://localhost:5000/api/health`

Stop with `docker compose down` (add `-v` to remove the `mongo-data` volume).

### Option 2: Manual Local Setup (Without Docker)

Requires **Node.js 20 LTS** and **MongoDB 7** running locally on port `27017` (or a MongoDB Atlas URI in `server/.env`).

1. **Start the API server** (Terminal 1):
   ```bash
   cd server && cp .env.example .env
   # Set JWT_SECRET (32+ chars) in server/.env
   npm ci && npm run dev
   ```

2. **Start the frontend client** (Terminal 2):
   ```bash
   cd client && cp .env.example .env && npm ci && npm run dev
   ```
   Open `http://localhost:5173`.

3. **Run the server test suite:**
   ```bash
   cd server && npm test
   ```

---

## Environment Variables

### Server (`server/.env.example`)

| Variable | Default | Required | Purpose |
| --- | --- | --- | --- |
| `PORT` | `5000` | no | HTTP port |
| `NODE_ENV` | `development` | no | `production` hides stacks, enables `trust proxy`, and enforces secret checks |
| `MONGO_URI` | `mongodb://localhost:27017/pingpulse` | yes | MongoDB connection string |
| `JWT_SECRET` | none | yes | Signing secret (32+ chars; startup refuses missing, short, or `change-me` in production) |
| `JWT_EXPIRES_IN` | `7d` | no | JWT lifetime |
| `CLIENT_ORIGIN` | `http://localhost:5173` | yes | Allowed CORS origin |
| `CHECK_TIMEOUT_MS` | `10000` | no | Per-check total deadline (ms) |
| `CHECK_RETRY_DELAY_MS` | `2000` | no | Delay before the single network/timeout retry (`0` in tests) |
| `ALLOW_PRIVATE_TARGETS` | `false` | no | Dev/test escape hatch; startup refuses `true` in production |
| `AUTH_RATE_LIMIT_MAX` | `10` | no | Max auth requests per 15 min per IP |
| `GENERAL_RATE_LIMIT_MAX` | `100` | no | Max `/api` requests per minute per IP |
| `DISCORD_WEBHOOK_URL` | empty | no | Stretch alerts (optional) |

### Client (`client/.env.example`)

| Variable | Default | Required | Purpose |
| --- | --- | --- | --- |
| `VITE_API_URL` | `http://localhost:5000/api` | yes | Browser-facing API base URL (baked at build time) |

### Root Docker Compose (`.env.example`)

| Variable | Default | Required | Purpose |
| --- | --- | --- | --- |
| `JWT_SECRET` | none | yes | Passed into the `server` container |

---

## API Overview

Base path: `/api`. JSON in and out (`10kb` body limit). Protected routes require `Authorization: Bearer <token>`.

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | No | Health check (`200` when MongoDB connected, `503` otherwise; unthrottled) |
| `POST` | `/api/auth/register` | No | Register a new user (`201`, rate limited) |
| `POST` | `/api/auth/login` | No | Authenticate and receive a JWT (`200`, rate limited) |
| `GET` | `/api/auth/me` | Yes | Return the authenticated user (`200`) |
| `GET` | `/api/monitors` | Yes | List user's monitors with `uptime24h` and `summary`; optional `?status=up\|down\|unknown\|paused` |
| `POST` | `/api/monitors` | Yes | Create a monitor (`201`; max 20 per user, SSRF-checked, unique `(user, url)`) |
| `GET` | `/api/monitors/:id` | Yes | Get one owned monitor (`200`, `404` if missing/foreign) |
| `PUT` | `/api/monitors/:id` | Yes | Full update of editable fields (`200`; resets `nextCheckAt` if URL or interval changed) |
| `DELETE` | `/api/monitors/:id` | Yes | Delete monitor and all its check results (`204`) |
| `PATCH` | `/api/monitors/:id/toggle` | Yes | Pause or resume monitor (`200`; resume sets `nextCheckAt = now`) |
| `GET` | `/api/monitors/:id/results` | Yes | `view=chart` (sampled up to 500 up points + all down checks) or `view=list` (paginated) for `range=24h\|7d\|30d` |
| `GET` | `/api/monitors/:id/stats` | Yes | Uptime %, avg/min/max latency, and check counts for `range=24h\|7d\|30d` |
| `POST` | `/api/monitors/:id/check` | Yes | Run an immediate manual check (`200`, 10 s atomic cooldown -> `429`) |

### Response & Error Envelopes

**Success:**
```json
{ "data": { "...": "..." } }
```

**Error** (`details` is included only on `400` validation errors):
```json
{
  "error": {
    "message": "Validation failed",
    "details": [
      { "field": "password", "message": "Password must be 8-72 characters" }
    ]
  }
}
```

---

## Testing

Run the full backend test suite with coverage:

```bash
cd server
npm test -- --coverage
```

### Verified Results

- **Suites:** 8 passed, 8 total (`auth`, `monitor`, `checker`, `ssrfGuard`, `scheduler`, `stats`, `health`, `errors`)
- **Tests:** 110 passed, 110 total (covering A1–A11, M1–M20, C1–C12, S1–S4, SC1–SC8, ST1–ST11, E1–E3, and health/hardening checks)
- **Coverage:**
  - Overall: **91.56%** statements / **91.46%** lines (threshold: 70%)
  - `src/services/`: **88.39%** statements / **88.19%** lines (threshold: 80%)
  - `src/utils/`: **94.66%** statements / **94.66%** lines (threshold: 80%)
  - `src/middleware/`: **93.15%** statements / **92.95%** lines (threshold: 80%)
- **Client build:** `cd client && npm run build` passes with zero errors.

### Continuous Integration

GitHub Actions (`.github/workflows/ci.yml`) runs on every push and pull request to `main`:
1. `server-test`: caches `mongodb-memory-server` (pinned to MongoDB `7.0.14`), runs `npm test -- --coverage` enforcing coverage thresholds, and runs `npm audit --audit-level=high` (non-blocking warning).
2. `client-build`: runs `npm ci` and `npm run build` in `client/`.
3. `docker-build`: depends on both jobs and runs `docker compose build`.

---

## Security Measures

- **Password Hashing & Login Timing:** `bcryptjs` (cost 10, max 72 chars); unknown-email logins still execute `bcrypt.compare` against a dummy hash to reduce timing differences and return the same `401 Invalid email or password` message.
- **JWT Authentication:** HS256 tokens signed with `JWT_SECRET` carrying only `{ sub, iat, exp }` (7-day expiry). In production, startup refuses to boot if `JWT_SECRET` is missing, shorter than 32 characters, or `'change-me'`.
- **Ownership Isolation (IDOR Protection):** Every `:id` monitor route resolves ownership through a single helper (`getOwnedMonitor`), returning `404 Monitor not found` for malformed IDs, missing records, and other users' monitors so resource existence is never leaked.
- **Hardening Middleware:** `helmet()`, strict `cors` (`origin: CLIENT_ORIGIN`, allowed methods/headers only, `credentials: false`), `express.json({ limit: '10kb' })`, and `app.set('trust proxy', 1)` in production.
- **Rate Limiting:** Auth endpoints limited to `10` req / 15 min / IP; general `/api` routes limited to `100` req / min / IP (`GET /api/health` stays unthrottled); manual checks enforce an atomic 10 s per-monitor cooldown via `lastManualCheckAt`.
- **NoSQL Injection & XSS:** All string inputs require `isString()` in `express-validator` before reaching Mongoose; React escapes rendered text and Nginx serves a `Content-Security-Policy` header.
- **SSRF Guard:** Uses Node's built-in `net.BlockList` to block private, loopback, link-local/cloud-metadata (`169.254.0.0/16`), and IPv6/IPv4-mapped private ranges. Validates IP literals and resolves DNS (`dns.lookup(..., { all: true })`) at monitor create/update and on every redirect hop (max 5 hops), destroying response streams once headers arrive. Production startup refuses `ALLOW_PRIVATE_TARGETS=true`.
  - *Documented v3 limitation:* Connection-level DNS pinning is not implemented; axios re-resolves hostnames when connecting, leaving a small DNS-rebinding window between guard check and socket connect.

---

## Design Decisions & Trade-offs

- **Single master cron (`nextCheckAt`) vs. job queue:** One `node-cron` tick querying MongoDB survives restarts and edits with zero re-registration and no Redis dependency, at the cost of single-instance scheduling.
- **`localStorage` JWT vs. `httpOnly` cookie:** Simple to attach as a Bearer header and immune to CSRF; XSS risk is mitigated by React escaping and Nginx CSP (upgrade path: `httpOnly` `SameSite` cookie + CSRF token).
- **Check-based uptime vs. time-weighted uptime:** `up / total * 100` is transparent and easy to audit, with precision bounded by the monitor's check interval.
- **No flap protection (single network retry):** Retrying once on network/timeout errors absorbs transient blips without adding extra state or delaying outage detection.
- **Point sampling keeping all down checks vs. server-side bucketing:** A lean query caps `up` points to ~500 while preserving every `down` check so outages always show as red markers on 30-day charts.
- **30-day TTL index vs. long-term rollups:** MongoDB's TTL index bounds storage automatically with zero cleanup code.
- **404 vs. 403 for foreign monitors:** Returning `404` avoids leaking whether another user's monitor ID exists.
- **Visibility-aware polling (`5 s` dashboard / `30 s` detail) vs. WebSockets:** Polling via `usePolling` avoids WebSocket state and reconnect failure modes; the dashboard uses a 5 s interval for snappier status feedback after checks complete (at the trade-off of slightly higher local polling frequency), while the heavier detail view polls every 30 s.
- **Tailwind CSS & `express-validator`:** Minimal dependencies (Tailwind v4 via its Vite plugin, no UI kits or icon packages) and readable, self-contained code.

---

## AI Development Experience (CodeZero / Code0)

I used the **CodeZero (`frigga.code0`) VS Code extension** connected to **GitHub Copilot CLI** as a structured, plan-gated workflow rather than blindly accepting generated code. Working one milestone task at a time from `DESIGN.md`, I relied on CodeZero's **Planned mode** (which blocks repository writes until I review and approve both the file scope and exact verification commands), its built-in **Security Reviewer** and **Bug Hunter** subagents, and its Git workflow to keep changes scoped and auditable.

Where CodeZero stood out was honest failure reporting—for example, halting `T1.1` when local MongoDB was down and refusing to mark `T2.2` complete when a Windows PowerShell quoting issue prevented its inline smoke test from running—rather than claiming unverified work was done. Every generated module was reviewed line-by-line against `DESIGN.md` layering rules (`routes -> controllers -> services -> models`) and verified independently with Jest, Supertest, `curl.exe`, and Vite builds.

### Code0 Usage Log

| # | Task | Prompt Summary | How CodeZero Helped | What I Independently Verified | Outcome |
| --- | --- | --- | --- | --- | --- |
| 1 | **T1.1 — Express server scaffold** | Implement the 10-file Express 4 ESM backend scaffold (`createApp(overrides)` split from `server.js`, config, `ApiError`, `asyncHandler`, logger, error/request middleware, `/api/health`) strictly from `DESIGN.md` with no extra dependencies. | Planned mode listed all 10 files and exact verification commands before writing. After `npm install`, it flagged 24 audit vulnerabilities (20 moderate, 4 critical) and honestly stopped when MongoDB refused connections on `localhost:27017` instead of marking the task done. | Started MongoDB locally, resolved an `EADDRINUSE` conflict on port 5000, verified `GET /api/health` returned `200 { "data": { "status": "ok" } }` and `GET /api/not-a-route` returned `404 { "error": { "message": "Route not found" } }`, and inspected `server/package.json` against Section 11.8. | Kept the 10-file scaffold and `createApp(overrides)` factory split; verified live endpoints and checked off `T1.1`. |
| 2 | **T1.1 — Repo hygiene & initial commit** | Create a root `.gitignore` covering `node_modules`, local `.env` files (keeping `.env.example`), `coverage`, and build output, then commit `T1.1`. | Inspected untracked files across the repo, created `.gitignore`, and staged only the intended `T1.1` files plus `package-lock.json`. | Checked `git status -s` and `git log --oneline` to confirm no secrets or build artifacts were staged and the working tree was clean. | Committed cleanly as `1eb2d46` (`feat: scaffold PingPulse server`). |
| 3 | **T1.2 — Vite + React 18 client scaffold** | Scaffold the 11-file React 18 + Vite client with React Router routes (`/login`, `/register`, `/`, `/monitors/:id`, `*`) and plain CSS only (no Tailwind/UI libraries). | Planned and generated the client manifest, Vite config, global CSS with keyboard focus styles, and 5 placeholder pages; ran `npm install`, `npm run build` (36 modules), and booted Vite on `http://localhost:5173/`, while explicitly noting browser route checks were still unconfirmed. | Ran `cd client && npm run build` myself to verify clean production bundling (585 ms) and checked `client/package.json` against Section 11.8 (noting the 2 reported npm audit items). | Kept the scaffold as the foundation for M6/M7 without adding unrequested auth or API logic early. |
| 4 | **T1.3 — Jest ESM & in-memory MongoDB harness** | Set up `.env.example` templates, cross-platform Jest ESM (`--experimental-vm-modules --runInBand`), `MongoMemoryServer`, `nock.disableNetConnect()`, test helpers, and a health smoke test. | Configured `jest.config.js` with Section 10.4 coverage thresholds, wrote `tests/setup.js` blocking external network calls while permitting loopback for Supertest, and lazily loaded future models in `tests/helpers.js` so tests could run before M2/M3 models existed. | Executed `cd server && npm test` and confirmed both the `200 /api/health` and `404` unknown-route tests passed against in-memory MongoDB without external network access. | Kept the harness unchanged—it supported all 110 backend tests later in the project with zero ESM/Windows issues. |
| 5 | **T2.1 — User model & auth validation** | Create `User.js`, `auth.validators.js`, and `validate.js` enforcing `isString()` (NoSQL injection protection), unique email index, hidden `passwordHash`, sanitized `toJSON`, and exact Section 9.1 messages. | Generated the schema, validator chains, and error-aggregating middleware in Planned mode, plus an inline Supertest smoke check testing object injection (`name: {}`), bad email, and short password in one request. | Ran `npm test` (2/2) and verified the smoke check returned `400` with all 3 field errors, confirmed the unique email index existed, and confirmed `_id`, `__v`, and `passwordHash` were stripped from `toJSON()`. | Kept all three files as generated and checked off `T2.1`. |
| 6 | **T2.2 — Register, login & auth rate limiter** | Implement `auth.service.js`, `auth.controller.js`, `auth.routes.js`, `rateLimiters.js`, and mount `/api/auth` with `bcryptjs` cost 10, constant-time dummy hash compare, HS256 `{ sub }` JWTs, and `express-rate-limit` `limit` option. | CodeZero's plan gate caught a missing Context section on the first draft and revised the plan before approval. When the inline smoke check failed to parse due to Windows PowerShell quote-stripping, CodeZero stopped honestly instead of marking `T2.2` done, then re-ran it via a PowerShell here-string to verify 201/409/400/200/401/429 responses and HS256 claims. | Independently tested `/api/auth/register` and `/api/auth/login` via piped `curl.exe --data-binary "@-"` (confirming 201, 409, 200, 401, and also catching `400 Invalid JSON body` + Helmet/CORS headers when quotes were stripped). | Kept the implementation after both the here-string smoke check and manual `curl.exe` checks passed. |
| 7 | **T2.2 — Targeted security & layering audit** | Ask CodeZero to verify `bcryptjs` cost 10, dummy-hash compare on unknown emails, `{ sub }` JWT payload, `limit` (not `max`) in `rateLimiters.js`, and zero Mongoose imports in `auth.controller.js`. | Confirmed every structural constraint across the 5 files and ran a read-only **Security Reviewer** subagent, which flagged two items: missing `JWT_SECRET` startup validation (already planned for `T8.1`) and login accepting passwords > 72 chars (matching `DESIGN.md`). | Reviewed the flagged findings against `DESIGN.md` Sections 7.1 and 9.1; confirmed `JWT_SECRET` startup checks were properly deferred to `T8.1` (and later implemented/tested there) and kept login password validation non-empty per spec. | Accepted the security review findings with no premature scope creep; addressed `JWT_SECRET` startup checks in `T8.1`. |
| 8 | **T2.3 — Auth middleware & `GET /api/auth/me`** | Add stateless Bearer JWT middleware (`auth.js`, no DB query, exact 401 messages) and protected `GET /api/auth/me` returning `401` if the user was deleted. | Implemented the middleware and endpoint in Planned mode, ran an in-memory smoke check across 6 cases (missing header, `Basic` non-Bearer, malformed, expired, valid, and deleted user), and ran a read-only **Security Reviewer** check (no issues found). | Verified `npm test` (2/2) and confirmed `auth.js` enforced `algorithm: 'HS256'`, validated string `sub`, and kept MongoDB queries out of the middleware layer. | Kept all changes cleanly aligned with Section 3.4 layering and ticked `T2.3`. |
| 9 | **T2.4 — Auth integration tests (`A1–A11`)** | Create `server/tests/auth.test.js` covering all 11 auth test cases (including `A4` object email injection and `A11` 11th-request 429 on a separate `createApp({ authRateLimitMax: 10 })` instance) and ensure `User.init()` runs in setup. | Reused existing `createUser()` and `authHeader()` helpers without duplicating code, added explicit `User.init()` in `tests/setup.js` so the unique email index existed before tests ran, and implemented `A1–A11`. | Ran `cd server && npm test -- --verbose` myself and verified all 13 tests (2 suites: `auth.test.js` A1–A11 + `health.test.js`) passed in 5.2 s. | Kept `auth.test.js` and `setup.js`; completed M2 with full integration coverage. |
| 10 | **Bug Fix — Dashboard not auto-updating after checks** | Diagnose and fix why completed monitor checks were not reflecting automatically on the dashboard until clicking into the monitor detail view. | Spawned its **Bug Hunter** subagent to trace polling/refetch logic across `client/src/` and `server/src/`, confirmed check results were persisting properly on the backend, and isolated the cause to the dashboard's 30-second polling interval. Updated `client/src/pages/Dashboard.jsx` to poll every 5 seconds without touching unrelated edits in `README.md` or `DESIGN.md`. | Reviewed `git diff -- client/src/pages/Dashboard.jsx`, confirmed `cd client && npm run build` succeeded, and manually verified in the browser that status changes now appear automatically on the dashboard without opening the detail page. | Kept the 5-second dashboard polling fix (and documented the trade-off of slightly higher local polling frequency vs. snappier UI feedback). |

---

## Known Limitations

- **Single-instance in-process scheduler:** Running multiple API replicas would duplicate checks; missed checks while the server is down are not backfilled.
- **Single check location:** A regional network issue appears as downtime.
- **Check-based uptime:** Accuracy is limited to the monitor's check interval rather than wall-clock seconds.
- **No flap protection:** One failed check (after one retry on network/timeout errors) flips status immediately.
- **Stateless `localStorage` JWTs:** Tokens last 7 days and cannot be revoked server-side; no password reset or email verification in MVP.
- **SSRF residual risks:** Any destination port is allowed (response bodies are never read/returned), and DNS rebinding between guard resolution and axios connect is an accepted risk (no connection pinning).
- **History bound to monitor ID:** Editing a monitor's URL retains prior check results.
- **30-day retention & chart sampling:** Raw checks expire after 30 days (no long-term rollups), and charts sample `up` checks down to ~500 points while keeping all `down` checks.
- **Polling-based UI refresh:** Dashboard polls every 5 s and the monitor detail page polls every 30 s, so UI state can lag slightly behind live checks.
- **Local Docker Compose + demo video instead of live cloud hosting:** Live cloud deployment (T9.3) was skipped in favor of a reproducible `docker compose up --build` setup and a recorded end-to-end demo video, avoiding sleeping free-tier instances that interrupt the in-process scheduler.

---

## Dependencies

| Package | Where | Why |
| --- | --- | --- |
| `express` (`4.x`) | server | HTTP framework |
| `mongoose` (`8.x`) | server | MongoDB ODM, schemas, indexes |
| `jsonwebtoken` | server | Sign and verify JWTs |
| `bcryptjs` | server | Password hashing (pure JavaScript, no native build) |
| `express-validator` | server | Request validation chains |
| `express-rate-limit` (`7.x+`) | server | Rate limiting (using the `limit` option) |
| `helmet` | server | Security headers for the API |
| `cors` | server | CORS from `CLIENT_ORIGIN` |
| `node-cron` | server | One-minute scheduler tick |
| `axios` | server & client | Outbound checks (server); API calls (client) |
| `dotenv` | server | Load `.env` in development |
| `jest`, `supertest`, `mongodb-memory-server`, `nock` | server (dev) | Test runner, HTTP assertions, in-memory DB, outbound HTTP mocking |
| `react` (`18.x`), `react-dom`, `react-router-dom` | client | UI and routing |
| `recharts` (`2.x`) | client | Latency chart |
| `tailwindcss` (`4.x`), `@tailwindcss/vite` | client | Utility-first styling for the React UI |
| `vite`, `@vitejs/plugin-react` | client (dev) | Build and dev server |

Node.js built-ins also used (no extra packages): `dns`, `net` (`BlockList`), `AbortSignal`.

---

## Future Improvements

- Discord / Slack / email down-and-recovery alerts with flap protection (e.g., 2 consecutive failures before alerting).
- Connection-level DNS pinning via a custom HTTP/HTTPS agent `lookup` hook to close the DNS-rebinding window.
- Public read-only status pages per user.
- Multi-instance scheduler coordination (atomic monitor claiming or a dedicated queue worker) and multi-region check probes.
- SSL certificate expiry checks and long-term hourly/daily uptime rollups beyond 30 days.
- `httpOnly` `SameSite` cookie auth with refresh tokens and server-side revocation.
