# PingPulse

[![CI](https://github.com/AaroAarav/PingPulse/actions/workflows/ci.yml/badge.svg)](https://github.com/AaroAarav/PingPulse/actions/workflows/ci.yml)

A self-hostable, minimal uptime and latency monitor for websites and HTTP APIs. Add a URL, run scheduled checks automatically, and track current status, latency history, and uptime percentage.

- **Demo Video:** [Demo Video](<LINK>) *(replace `<LINK>` with the final recording URL)*
- **Design Specification:** [DESIGN.md](./DESIGN.md)

## Screenshots

<!-- TODO (T10.2): Add screenshots to docs/ (e.g., login/register, dashboard, form validation, 24h/7d detail chart, SSRF error, mobile view, CI coverage) and embed them here once captured. -->
*Screenshots will be embedded here from `docs/` once captured in T10.2.*

---

## Features

- **Authentication:** Register, login, logout, and persistent sessions via stateless JWT (`Authorization: Bearer <token>`).
- **Monitor CRUD:** Create, view, edit, and delete HTTP/HTTPS monitors (name, URL, check interval of 1, 5, 10, 30, or 60 minutes; cap of 20 monitors per user; duplicate `(user, url)` rejected with `409`).
- **Pause & Resume:** Toggle any monitor between active and paused; resuming schedules an immediate check on the next tick.
- **Automated Check Engine:** Single master `node-cron` scheduler running every minute, querying due monitors (`isActive && nextCheckAt <= now`) in batches of 10 with overlap protection, `GET` checks with a 10 s deadline, up to 5 manual redirect hops, and 1 retry on network/timeout errors.
- **30-Day History Retention:** `CheckResult` documents automatically expire after 30 days via a MongoDB TTL index.
- **Dashboard:** Summary bar (total, up, down, unknown, paused), status filter, monitor cards with accessible status badges (text + icon + color), 24h uptime %, last checked time / error text, and 30 s background polling.
- **Monitor Detail Page:** Recharts latency line chart with red failure markers, range selector (`24h`, `7d`, `30d`), uptime and latency stats (avg, min, max, total checks), and paginated recent checks table.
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
| Frontend | React 18, React Router 6, Vite, Plain CSS | Fast SPA build, zero CSS framework overhead, fully explainable responsive styles. |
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
        └── components/             # Navbar, ProtectedRoute, SummaryBar, StatusFilter,
                                    # MonitorCard, StatusBadge, MonitorForm, Modal,
                                    # ConfirmDialog, LatencyChart, RangeSelector,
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
- **30 s polling vs. WebSockets:** Since the minimum check interval is 1 minute, 30 s visibility-aware polling (`usePolling`) is fresh enough with far fewer failure modes.
- **Plain CSS & `express-validator`:** Minimal dependencies and readable, self-contained code.

---

## AI Development Experience & Code0 Usage Log

PingPulse was built milestone-by-milestone from [DESIGN.md](./DESIGN.md) using **CodeZero (`frigga.code0`)** alongside **GitHub Copilot CLI**:

- **Planned mode:** Each task (e.g. `T2.3`, `T2.4`) was scoped against specific `DESIGN.md` sections and acceptance criteria, reviewed as an approved plan before editing files, and constrained to one milestone at a time.
- **Code Graph:** Used to trace layering boundaries (`routes -> controllers -> services -> models`) and verify call sites before modifying shared helpers like `createApp`, `errorHandler`, and `Modal`.
- **Git Tree:** Used to inspect diffs per milestone, keep `.env` files untracked, and group changes into clean Conventional Commits.

### Code0 Usage Log

> Records below track real development tasks. Entries marked `TODO` are placeholders to be filled in with personal verification notes before final submission (no entries fabricated).

| Task | Prompt Summary | How It Helped | What I Verified Myself | Outcome |
| --- | --- | --- | --- | --- |
| **T2.3 Auth middleware & `/api/auth/me`** (Plan `6b1bee3ca25f3964b6497764`) | Verify Bearer JWTs without querying the DB, add `GET /api/auth/me`, leave T2.4 and M3 untouched. | *TODO: Add notes on how Code0 Planned mode helped scaffold `middleware/auth.js` and route wiring.* | *TODO: Add commands/checks you ran manually.* | *TODO: Note what you kept or adjusted.* |
| **T2.4 Auth integration tests (A1–A11)** (Plan `6b1befd6a25f3964b649781c`) | Implement A1–A11 in Jest ESM + Supertest against `createApp()`, initialize `User` indexes and helpers. | *TODO: Add notes on how Code0 helped draft A1–A11 and test helpers.* | *TODO: Add test run and edge cases verified.* | *TODO: Note what you kept or adjusted.* |
| **M3–M5 Check engine, SSRF guard & stats** | *TODO: Summarize prompt/constraints given for SSRF guard, nock checker tests, or chart sampling.* | *TODO* | *TODO* | *TODO* |
| **M8–M9 Hardening, accessibility, Docker & CI** | Harden Express middleware/env checks, add E1–E3 tests, audit a11y/mobile CSS, create Dockerfiles, Compose, and CI. | Implemented strict CORS, general rate limiter, startup secret checks, E1–E3 + error-handler branch tests, `Modal` focus fix, responsive CSS, Dockerfiles, Compose, and `ci.yml`. | Ran `cd server && npm test -- --coverage` (8 suites, 110 tests, 91.56% stmts / 91.46% lines) and `cd client && npm run build` (0 errors); *TODO: add manual Docker Compose & browser QA notes.* | Kept all hardening, test, and DevOps configs; pushed to `main` to verify GitHub Actions CI. |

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
- **30 s UI polling:** Dashboard and detail pages can lag behind live checks by up to 30 seconds.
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
