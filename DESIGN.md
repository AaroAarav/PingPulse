# PingPulse: Detailed Design Doc (v1.0, Complete: Sections 0-16)

> **Status:** Detailed design. Supersedes the DESIGN.md skeleton v0.1. Save this document as DESIGN.md in the repo root (it replaces the skeleton); the rest of the doc refers to it by that name.\
**Purpose:** Self-contained spec so any developer or AI assistant can build PingPulse with no extra context.\
**Numbering:** Sections follow the 16-part list in the request (1 Product ... 16 Risks). The skeleton's old numbers are not reused. Section 0 is new.\
**Parts:** Complete document, 16 sections.

## 0. Assumptions, Gaps and Decisions

### 0.1 Assumptions

| # | Assumption |
| --- | --- |
| A1 | One developer, \~2 days of coding plus 1 day polish. Single server instance. |
| A2 | Node.js 20 LTS, MongoDB 7, ES modules (`"type": "module"`) on server and client. |
| A3 | Validation library: **express-validator**. Styling: **Tailwind CSS v4** via `@tailwindcss/vite` (one `styles.css` with `@import "tailwindcss"`, a few shared component classes, and custom animations; utilities in JSX). |
| A4 | Alerts are **stretch** and use a Discord webhook only. Email is dropped. |
| A5 | Demo deployment: Render (API + static client) with MongoDB Atlas free tier. |
| A6 | Max 20 monitors per user (keeps load and storage predictable). |
| A7 | All timestamps stored as UTC; the client formats in local time. |

**Decided during review (moved here from the open decisions in Section 16.2):** **A8** Express 4. **A9** `bcryptjs` for password hashing. **A10** A timeout is retried once, like a network error. Section 16.2 keeps these rows for traceability, marked as decided.

**Scope cut (v3):** HEAD and expectedStatus, the DNS-pinning agent, and server-side bucketing were removed to keep the project explainable. Every reference to them in this document has been updated.

### 0.2 Gaps and contradictions found in DESIGN.md, and the resolution

| # | Issue in skeleton | Decision |
| --- | --- | --- |
| G1 | `expectedStatus` "default 200" contradicts "any 2xx counts as up if unset". | Resolved by scope cut: expectedStatus removed; any 2xx is up. |
| G2 | "Master cron selects monitors that are due" but no field says when a monitor is due. | Add **`nextCheckAt`** (Date, indexed) to `Monitor`. Due = `isActive && nextCheckAt <= now`. |
| G3 | Redirect policy undefined. | Follow up to **5** redirects manually; run the SSRF guard on **every hop**. |
| G4 | `GET /monitors` needs 24h uptime for every monitor (N+1 risk). | One aggregation over `CheckResult` for all the user's monitor ids (Section 5/6). |
| G5 | A 30-day chart of 1-minute checks is 43,200 points. | Results endpoint caps points by sampling (all down checks kept), see Section 5.4. |
| G6 | No monitor cap per user; no retry policy; no pagination rules. | Cap of 20 (A6); 1 immediate retry on network error only; pagination defined in Section 5. |
| G7 | `HEAD` with `expectedStatus` is ambiguous (some servers reject HEAD). | Resolved by scope cut: HEAD removed; checks always use GET. |
| G8 | SSRF note blocks IP literals only; DNS names can resolve to private IPs. | Resolve DNS and test every returned address at create, update and every hop; connection pinning is not implemented (accepted risk). |
| G9 | Skeleton tree nests `tests/` oddly under `src/`. | `server/tests/` is a sibling of `server/src/`. |
| G10 | Unique monitor naming not specified. | Duplicate names allowed; duplicate **(user, url)** rejected with 409. |
| G11 | `lastStatusChangeAt` initial value unclear. | Set when status first moves from `unknown` to `up`/`down`. |

## 1. Product Definition

### 1.1 Problem statement

Developers and small teams need to know when a website or API goes down and how reliable it has been, but paid SaaS monitors are costly or overbuilt. PingPulse is a self-hostable, minimal uptime monitor: add a URL, get automatic checks, see status, latency history and uptime %.

### 1.2 Target users

Indie developers, students with side projects, and small teams running a handful of services (1-20 endpoints).

### 1.3 Personas

| Persona | Profile | Goal | Pain point |
| --- | --- | --- | --- |
| **Asha**, indie developer | Runs 3 side-project APIs on free hosting | Know when free-tier hosting sleeps or crashes | Does not want a paid tool or a complex setup |
| **Marcus**, startup backend lead | 6 services, small team | Quick view of which service is down right now and last week's reliability | Existing tools are cluttered; needs an uptime % for reports |
| **Priya**, freelance web developer | Hosts client sites | Prove uptime to clients; get warned before the client notices | Needs history, not just a current ping |

### 1.4 Scope

| In scope (MVP) | Stretch (only if time remains) | Out of scope |
| --- | --- | --- |
| Register, login, JWT auth | Discord down/recovery alert | Multi-region checks |
| Monitor CRUD (name, URL, interval) | Public status page per user | SSL expiry checks |
| Pause / resume | Email alerts | Teams, orgs, billing, OAuth |
| Scheduler with due-monitor selection |  | WebSockets / push (polling only) |
| Stored check results with 30-day TTL |  | Password reset, email verification |
| Dashboard: status badge, uptime %, last checked |  | Custom headers, request bodies, auth on target |
| Detail page: latency chart, range selector, stats, recent checks |  | Keyword or JSON assertions |
| Manual "check now" |  | Mobile app |
| Validation, central error handling, SSRF guard, rate limiting |  |  |
| Jest + Supertest tests, Docker Compose, GitHub Actions, README |  |  |

### 1.5 User stories with acceptance criteria

IDs (US-xx) are referenced by tests in Section 10.

**US-01 Register.** As a new user I can create an account.

- Given I am on `/register`, When I submit a valid name, unused email and password of 8+ characters, Then my account is created, I receive a token and I land on the dashboard.
- Given the email is already registered, When I submit, Then I see "Email already registered" and no account is created.
- Given the password is shorter than 8 characters, When I submit, Then I see a field-level error and no request is sent.

**US-02 Login.** As a user I can sign in.

- Given valid credentials, When I submit, Then I get a token and go to the dashboard.
- Given a wrong email or password, When I submit, Then I see "Invalid email or password" (same message for both cases).
- Given I have a valid token and open `/login`, Then I am redirected to `/`.

**US-03 Logout.** As a user I can sign out.

- Given I am logged in, When I click Logout, Then the token is removed from the browser and I am sent to `/login`.
- Given I am logged out, When I open `/`, Then I am redirected to `/login`.

**US-04 Add monitor.** As a user I can add a URL to monitor.

- Given a valid name, http/https URL and allowed interval, When I submit, Then the monitor is created with status `unknown` and a first check runs within 1 minute.
- Given a URL that resolves to a private or loopback address, When I submit, Then I see "URL points to a private or blocked address".
- Given I already have 20 monitors, When I submit, Then I see "Monitor limit reached (20)".
- Given the same URL already exists in my list, When I submit, Then I see "You already monitor this URL" (409).

**US-05 List and dashboard.** As a user I can see all my monitors at a glance.

- Given I have monitors, When I open `/`, Then I see a summary (total, up, down) and one card each with status badge, 24h uptime % and last checked time.
- Given I have none, Then I see an empty state with an "Add monitor" button.
- Given another user owns monitors, Then I never see them.

**US-06 Edit monitor.** As a user I can change a monitor.

- Given a valid change, When I save, Then the monitor updates and `nextCheckAt` is recalculated if the interval or URL changed.
- Given a monitor owned by someone else, When I request it, Then the API returns 404.

**US-07 Pause / resume.** As a user I can stop and restart checks.

- Given an active monitor, When I click Pause, Then `isActive=false`, no new checks run and the badge shows "Paused".
- Given a paused monitor, When I click Resume, Then `isActive=true` and `nextCheckAt=now` so a check runs within a minute.

**US-08 Delete monitor.** As a user I can remove a monitor.

- Given I confirm the dialog, When I delete, Then the monitor and all its check results are removed and I return to the dashboard.
- Given I cancel the dialog, Then nothing changes.

**US-09 Automatic checks.** As a user I want checks to run on my chosen interval.

- Given an active monitor with interval 5, When 5 minutes have passed since its last check, Then one new `CheckResult` is stored and `currentStatus`, `lastCheckedAt`, `nextCheckAt` update.
- Given a target times out after 10s, Then the result is `down` with `error="timeout"`.
- Given one check throws an unexpected error, Then other checks in the same cycle still complete.

**US-10 Monitor detail.** As a user I can see history.

- Given I open `/monitors/:id`, Then I see a latency chart, range selector (24h, 7d, 30d), stats (uptime %, avg/min/max latency, total checks) and the 20 most recent checks.
- Given there is no data in the range, Then I see "No checks in this range yet" and uptime shows "N/A".

**US-11 Manual check.** As a user I can test now.

- Given a monitor, When I click "Check now", Then a check runs immediately, a result is stored and the page refreshes with it.
- Given I click twice within 10 seconds, Then the second request is rejected with 429.

**US-12 Data isolation.** As a user my data is private.

- Given user B requests user A's monitor by id on any endpoint, Then the response is 404 (not 403, so existence is not leaked).

## 2. User Workflows

Each flow lists the happy path, then edge cases (EC).

### 2.1 Register

1. User opens `/register`, fills name, email, password, confirm password.
2. Client validates; `POST /api/auth/register`.
3. Server validates, lowercases the email, hashes the password (bcrypt, cost 10), saves the user, returns `{ token, user }`.
4. Client stores token, updates `AuthContext`, navigates to `/`.

EC: duplicate email (409, concurrent double-submit relies on the unique index); password mismatch (client only); network failure (generic banner, form data kept); email with uppercase or spaces (trimmed, lowercased); submit button disabled while loading to stop double submit.

### 2.2 Login

1. User enters email and password; `POST /api/auth/login`.
2. Server finds user, compares with bcrypt, returns `{ token, user }`.
3. Client stores token and navigates to the originally requested route, or `/`.

EC: wrong credentials (401, identical message); unknown email (still runs a dummy bcrypt compare to avoid timing difference); rate limit hit (429, banner "Too many attempts, try again later"); expired token on load (`GET /auth/me` returns 401, client clears token and redirects).

### 2.3 Add monitor

1. On `/`, user clicks "Add monitor"; a modal form opens (name, URL, interval).
2. Client validates; `POST /api/monitors`.
3. Server validates, runs the SSRF check on the URL, checks the cap and duplicates, saves with `currentStatus=unknown`, `nextCheckAt=now`.
4. Dashboard list refreshes; the card shows "Unknown" until the first check (within 1 minute).

EC: URL without scheme (client auto-prefix is NOT done; show error "URL must start with http:// or https://"); URL with credentials (`user:pass@host`) rejected; URL over 2048 chars rejected; blocked address (400); cap reached (400); duplicate (409); DNS lookup fails at creation (accepted; the first check will record `down` with the DNS error, since a site may be temporarily unresolvable).

### 2.4 Edit monitor

1. On detail page, click Edit; the same form opens pre-filled.
2. `PUT /api/monitors/:id` with the full editable field set.
3. Server re-validates, re-runs SSRF check if URL changed, saves; if `url` or `intervalMinutes` changed, sets `nextCheckAt=now`.

EC: monitor deleted in another tab (404, client shows "Monitor not found" and redirects); change URL to a duplicate (409); changing the URL keeps old history (documented limitation: history belongs to the monitor, not the URL).

### 2.5 Pause / resume

1. Click Pause or Resume; `PATCH /api/monitors/:id/toggle`.
2. Server flips `isActive`. On resume sets `nextCheckAt=now` and keeps `currentStatus`. On pause sets nothing else.
3. UI updates the badge and button label from the response.

EC: a check already in flight when pausing finishes and its result is still stored (acceptable; documented); rapid double click (button disabled while request pending); paused monitors are excluded from dashboard counts of up/down but included in total.

### 2.6 Delete

1. Click Delete; confirm dialog ("Delete monitor and its history? This cannot be undone.").
2. `DELETE /api/monitors/:id`; server deletes monitor then `CheckResult.deleteMany({ monitor: id })`; returns 204.
3. Client navigates to `/`.

EC: delete during an in-flight check (the late result is written for a missing monitor; the checker verifies the monitor still exists before saving, otherwise discards); already deleted (404).

### 2.7 View detail

1. Open `/monitors/:id`; client calls `GET /monitors/:id`, `/stats?range=24h`, `/results?range=24h` in parallel.
2. Changing the range re-fetches stats and results. Page polls every 30s.

EC: invalid id format (404); monitor with no data (empty state); range param invalid (400); polling continues only while the tab is mounted.

### 2.8 Manual check

1. Click "Check now"; `POST /api/monitors/:id/check`.
2. Server runs the same `checker.service.check` used by the scheduler and returns the new `CheckResult` plus updated monitor status.
3. UI prepends the result to recent checks and refreshes the chart.

EC: paused monitor (allowed; result stored, status updated); target slow (request can take up to \~22s with retry; button shows spinner); per-monitor cooldown of 10s (429).

### 2.9 Logout

1. Click Logout; client removes token from localStorage, clears `AuthContext`, navigates to `/login`.

EC: token remains valid server-side until expiry (stateless JWT; documented trade-off); multiple tabs (the `storage` event clears the others).

## 3. System Architecture

### 3.1 Component diagram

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

### 3.2 Request lifecycle (API)

1. Request enters `app.js`: `helmet` -> `cors` -> `express.json({ limit: '10kb' })` -> request logger.
2. Router matches `/api/...`; route-level `rateLimit` (auth routes) runs.
3. `auth` middleware verifies the JWT and sets `req.user = { id }` (monitor routes only).
4. Validation chain (express-validator) then `validate` middleware returns 400 on failure.
5. Controller (wrapped in `asyncHandler`) reads validated input, calls a service, sends `{ data }`.
6. Any thrown error reaches `errorHandler`, which maps it to the standard envelope.
7. Unmatched routes hit a 404 handler that throws `ApiError(404, 'Route not found')`.

### 3.3 Scheduler lifecycle

1. `server.js` connects to MongoDB, then calls `scheduler.start()`, then `app.listen`.
2. `scheduler.start()` registers ONE cron job (`* * * * *`, every minute). No per-monitor jobs, so restarts need no re-registration.
3. Each tick: guard flag `isRunning` skips the tick if the previous one is still working (no overlap).
4. Tick selects due monitors, runs them in batches of 10 with `Promise.allSettled`, logs a one-line summary.
5. On `SIGTERM`/`SIGINT`: stop the cron job, wait for the current tick (max 15s), close Mongo, exit.
6. Missed ticks while the server was down are NOT replayed. On restart overdue monitors have `nextCheckAt` in the past and run at the first tick.

### 3.4 Backend layering rules

| Layer | Folder | Allowed | Forbidden |
| --- | --- | --- | --- |
| Routes | `routes/` | Map method + path to validators, middleware and a controller | Any logic, DB access |
| Controllers | `controllers/` | Read `req`, call services, shape response, set status code | Mongoose calls, business rules, axios |
| Services | `services/` | Business logic, DB queries via models, checker, stats, scheduler | `req`/`res` objects |
| Models | `models/` | Schemas, indexes, instance helpers, `toJSON` cleanup | Business logic, HTTP concerns |
| Middleware | `middleware/` | `auth`, `validate`, `errorHandler`, rate limiters | DB queries other than loading the user id from the token |
| Utils | `utils/` | `ApiError`, `asyncHandler`, `ssrfGuard`, `logger` | State |

Rule: dependencies point downward only (routes -> controllers -> services -> models). Services never import controllers.

### 3.5 Key technical decisions

| Decision | Chosen | Why | Rejected alternative |
| --- | --- | --- | --- |
| Scheduling | One master cron + `nextCheckAt` query | Survives restarts, simple to explain, one job to debug | Per-monitor cron jobs (must rebuild on restart and on every edit) |
| Queue | None, in-process batches | Enough for <=20 monitors per user at small scale | BullMQ + Redis (extra infra, over-engineering) |
| Auth | JWT in `Authorization` header | Stateless, simple, standard for MERN | Server sessions (needs session store) |
| Token storage (client) | localStorage | Simple; XSS risk mitigated by React escaping and a CSP header set in nginx.conf (helmet only covers the API, not the static client) | httpOnly cookie (needs CSRF protection and cookie CORS config; noted as the upgrade path) |
| Validation | express-validator | Chain style reads like rules, well known | Zod (good, but a second schema language beside Mongoose) |
| Retention | TTL index, 30 days | Zero code, bounded storage | Cron cleanup job (more code and failure modes) |
| HTTP client | axios with manual redirect loop | `maxRedirects: 0` lets us check each hop for SSRF | Built-in `fetch` (fine, but team already uses axios and has timeout/validateStatus ergonomics) |
| Frontend refresh | Polling every 30s | Matches 1-minute minimum interval | WebSockets/SSE (more moving parts, non-goal) |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`) | Consistent design tokens, no config file, tiny purged CSS output | Plain CSS (more hand-written rules to keep consistent) |
| Chart library | Recharts | React-native API, enough features | Chart.js (imperative wrapper) |

### 3.6 Final folder structure

This replaces the tree in the skeleton (`tests/` is a sibling of `src/`, not inside it).

```
pingpulse/
├── README.md, DESIGN.md, docker-compose.yml, .env.example, .gitignore
├── docs/                      # screenshots
├── .github/workflows/ci.yml
├── server/
│   ├── package.json, .env.example, Dockerfile, .dockerignore, jest.config.js
│   ├── src/
│   │   ├── app.js (exports createApp(overrides)), server.js (calls createApp, connects DB, starts scheduler)
│   │   ├── config/            env.js, db.js
│   │   ├── models/            User.js, Monitor.js, CheckResult.js
│   │   ├── routes/            auth.routes.js, monitor.routes.js
│   │   ├── controllers/       auth.controller.js, monitor.controller.js
│   │   ├── validators/        auth.validators.js, monitor.validators.js
│   │   ├── services/          auth.service.js, monitor.service.js, checker.service.js,
│   │   │                      scheduler.service.js, stats.service.js,
│   │   │                      notifier.service.js (stretch)
│   │   ├── middleware/        auth.js, validate.js, errorHandler.js,
│   │   │                      rateLimiters.js, requestLogger.js
│   │   └── utils/             ApiError.js, asyncHandler.js, logger.js, ssrfGuard.js
│   └── tests/                 setup.js, helpers.js, auth.test.js, monitor.test.js,
│                              checker.test.js, ssrfGuard.test.js, scheduler.test.js,
│                              stats.test.js, errors.test.js
└── client/
    ├── package.json, .env.example, Dockerfile, .dockerignore, nginx.conf,
    │   vite.config.js, index.html
    └── src/
        ├── main.jsx, App.jsx, styles.css
        ├── api/               client.js, auth.js, monitors.js
        ├── context/           AuthContext.jsx
        ├── hooks/             usePolling.js
        ├── utils/             getErrorMessage.js, chart.js, validation.js
        ├── pages/             Login, Register, Dashboard, MonitorDetail, NotFound (.jsx)
        └── components/        Navbar, ProtectedRoute, SummaryBar, StatusFilter, MonitorCard,
                               StatusBadge, MonitorForm, Modal, ConfirmDialog, LatencyChart,
                               RangeSelector, StatsPanel, RecentChecksTable,
                               Spinner, ErrorMessage, EmptyState (.jsx)
```

## 4. Data Design

### 4.1 Relationships

```mermaid
erDiagram
  USER ||--o{ MONITOR : owns
  MONITOR ||--o{ CHECKRESULT : has
```

A user has many monitors (max 20). A monitor has many check results (TTL-capped at 30 days). Deleting a monitor deletes its results in `monitor.service.remove` (no Mongoose middleware, so the behavior is visible in code).

### 4.2 User schema (`models/User.js`)

| Field | Type | Req | Default | Validation | Index | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `name` | String | yes | - | trim, 1-50 chars | - |  |
| `email` | String | yes | - | trim, lowercase, valid email, max 254 | **unique** | Unique index backs the 409 |
| `passwordHash` | String | yes | - | - | - | `select: false`; never in responses |
| `createdAt` / `updatedAt` | Date | auto | now | - | - | `timestamps: true` |

`toJSON` returns `{ id, name, email, createdAt }` only.

### 4.3 Monitor schema (`models/Monitor.js`)

| Field | Type | Req | Default | Validation | Index | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `user` | ObjectId ref User | yes | - | - | yes (compound below) | Owner |
| `name` | String | yes | - | trim, 1-60 chars | - |  |
| `url` | String | yes | - | trim, http/https, max 2048, no credentials | in compound unique | Normalized before save with new URL(url).href (lowercases scheme and host, drops default ports, resolves dot segments); the stored value is what the duplicate check compares |
| `intervalMinutes` | Number | no | `5` | enum `1, 5, 10, 30, 60` | - |  |
| `isActive` | Boolean | no | `true` | - | in due index |  |
| `currentStatus` | String | no | `unknown` | enum `up`, `down`, `unknown` | - |  |
| `lastCheckedAt` | Date | no | `null` | - | - |  |
| `lastStatusChangeAt` | Date | no | `null` | - | - | G11 |
| `nextCheckAt` | Date | no | now at create | - | in due index | G2 |
| `lastError` | String | no | `null` | max 200 | - | Shown on card when down |
| `createdAt` / `updatedAt` | Date | auto | now | - | - |  |

Also add **`lastManualCheckAt`** (Date, default `null`, never returned by the API). It is set atomically when a manual check starts and enforces the 10-second cooldown (Section 5.4). It is separate from `lastCheckedAt` because `lastCheckedAt` is written only after a check finishes, and scheduled checks also write it.

Indexes:

```js
monitorSchema.index({ user: 1, createdAt: -1 });                 // list a user's monitors
monitorSchema.index({ user: 1, url: 1 }, { unique: true }); // duplicate guard (G10)
monitorSchema.index({ isActive: 1, nextCheckAt: 1 });            // scheduler due query
```

### 4.4 CheckResult schema (`models/CheckResult.js`)

| Field | Type | Req | Default | Validation | Index | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `monitor` | ObjectId ref Monitor | yes | - | - | compound |  |
| `status` | String | yes | - | enum `up`, `down` | - |  |
| `statusCode` | Number or null | no | `null` | - | - | null on network error |
| `responseTimeMs` | Number or null | no | `null` | >= 0 | - | null if no response |
| `error` | String or null | no | `null` | max 200 | - | `timeout`, `dns_error`, `connection_refused`, `blocked_address`, `too_many_redirects`, `unexpected_status`, `network_error` |
| `checkedAt` | Date | yes | now | - | compound + TTL |  |

```js
checkResultSchema.index({ monitor: 1, checkedAt: -1 });                 // history and stats queries
checkResultSchema.index({ checkedAt: 1 }, { expireAfterSeconds: 2592000 }); // 30-day TTL
```

`timestamps` is disabled on this model; only `checkedAt` exists.

**JSON output (all models):** each schema defines a `toJSON` transform that sets `id = _id.toString()` and removes `_id` and `__v`; it also removes `passwordHash` on `User` and `lastManualCheckAt` on `Monitor`.

### 4.5 Query patterns

| Query | Used by | Index used |
| --- | --- | --- |
| `Monitor.find({ user }).sort({ createdAt: -1 })` | `GET /monitors` | `user + createdAt` |
| `Monitor.find({ _id, user })` | every `:id` route (ownership check) | `_id` |
| `Monitor.find({ isActive: true, nextCheckAt: { $lte: now } }).limit(200)` | scheduler tick | `isActive + nextCheckAt` |
| `CheckResult.find({ monitor, checkedAt: { $gte: since } }).sort({ checkedAt: 1 })` | results endpoint | `monitor + checkedAt` |
| `CheckResult.aggregate([{ $match: { monitor: { $in: ids }, checkedAt: { $gte: since } } }, { $group: { _id: { monitor: '$monitor', status: '$status' }, n: { $sum: 1 } } }])` | list uptime (G4) | `monitor + checkedAt` |
| `CheckResult.deleteMany({ monitor })` | delete monitor | `monitor + checkedAt` |

### 4.6 Retention and growth estimate

Worst case per monitor at the 1-minute interval: 1,440 results/day, 43,200 in 30 days. At about 150 bytes per document plus index overhead (\~250 bytes), that is \~11 MB per monitor. At the cap of 20 monitors per user, \~220 MB per user worst case. A realistic mix (mostly 5-minute checks): 8,640 results per monitor, \~2 MB. A demo with 5 users and 5 monitors each stays well under 100 MB, inside the Atlas free tier (512 MB). The TTL monitor in MongoDB runs about every 60 seconds and removes expired documents; deletion can lag slightly, so 30 days is a ceiling, not an exact cutoff.

## 5. API Specification

### 5.1 Conventions

| Item | Rule |
| --- | --- |
| Base path | `/api`. Express 4 is assumed (so `asyncHandler` is required). |
| Format | JSON in and out. `Content-Type: application/json`. Body limit 10 KB. |
| Auth | `Authorization: Bearer <token>` on every route except `register` and `login`. |
| IDs | MongoDB ObjectId strings, exposed as `id` (never `_id`). A malformed id returns 404, not 400. |
| Dates | ISO 8601 UTC strings, e.g. `2026-12-11T09:30:00.000Z`. |
| Success envelope | `{ "data": ... }`. `204` has no body. |
| Error envelope | `{ "error": { "message": "...", "details": [ { "field": "email", "message": "..." } ] } }`. `details` appears only on 400 validation errors. |
| Range param | `range` is one of `24h`, `7d`, `30d`; default `24h`. Anything else: 400 `range must be one of 24h, 7d, 30d`. |
| Pagination | Only on `GET /monitors/:id/results?view=list` (`page` from 1, `limit` default 20, max 100). `GET /monitors` is not paginated because the cap is 20. |

**Errors that apply to every protected route** (not repeated per endpoint):

| Status | Message | When |
| --- | --- | --- |
| 401 | `Authentication required` | No `Authorization` header or not `Bearer` format |
| 401 | `Invalid or expired token` | Bad signature, malformed or expired token |
| 404 | `Monitor not found` | Id malformed, missing, or owned by another user (`:id` routes) |
| 429 | `Too many requests, please try again later` | Rate limit hit (limits in Section 7) |
| 500 | `Internal server error` | Unhandled error; no stack trace in production |

Example validation error (400):

```json
{ "error": { "message": "Validation failed", "details": [
  { "field": "password", "message": "Password must be 8-72 characters" } ] } }
```

### 5.2 Shared objects

**User** (never includes the hash):

```json
{ "id": "665f1c...", "name": "Asha", "email": "asha@example.com", "createdAt": "2026-12-11T09:00:00.000Z" }
```

**Monitor**:

```json
{ "id": "6660aa...", "name": "My API", "url": "https://api.example.com/health",
  "intervalMinutes": 5, "isActive": true, "currentStatus": "up",
  "lastCheckedAt": "2026-12-11T09:25:00.000Z", "lastStatusChangeAt": "2026-12-10T18:00:00.000Z",
  "nextCheckAt": "2026-12-11T09:29:55.000Z", "lastError": null,
  "createdAt": "2026-12-10T17:55:00.000Z", "updatedAt": "2026-12-11T09:25:00.000Z" }
```

`GET /monitors` items add `uptime24h` (number 0-100 with up to 2 decimals, or `null` when no checks in 24h).

**CheckResult**: `{ id, status, statusCode, responseTimeMs, error, checkedAt }`.

### 5.3 Auth endpoints

#### POST `/auth/register` (no auth, rate limited)

| Field | Rule | Error message |
| --- | --- | --- |
| `name` | string, trimmed, 1-50 chars | `Name must be 1-50 characters` |
| `email` | string, valid email, max 254, lowercased | `Enter a valid email address` |
| `password` | string, 8-72 chars (bcrypt ignores bytes past 72) | `Password must be 8-72 characters` |

Success `201`:

```json
{ "data": { "token": "<jwt>", "user": { "id": "665f1c...", "name": "Asha", "email": "asha@example.com", "createdAt": "..." } } }
```

Errors: `400 Validation failed` (with details), `409 Email already registered`, `429`.

#### POST `/auth/login` (no auth, rate limited)

Body: `email` (valid email), `password` (non-empty string). Success `200`: same shape as register. Errors: `400 Validation failed`, `401 Invalid email or password` (same text for unknown email and wrong password), `429`.

#### GET `/auth/me` (auth)

Success `200`: `{ "data": { "user": { ... } } }`. Errors: the common 401s.

### 5.4 Monitor endpoints (all require auth; all scoped to `req.user.id`)

**Editable fields** (used by create and update):

| Field | Required | Rule | Error message |
| --- | --- | --- | --- |
| `name` | yes | string, trimmed, 1-60 | `Name must be 1-60 characters` |
| `url` | yes | string, max 2048, starts with `http://` or `https://`, parseable, no `user:pass@` | `URL must start with http:// or https://`, `URL must be 2048 characters or fewer`, `URL must not contain credentials` |
| `intervalMinutes` | no, default `5` | integer in `1, 5, 10, 30, 60` | `Interval must be one of 1, 5, 10, 30, 60` |

Services additionally enforce (not validators): SSRF check -> `400 URL points to a private or blocked address`; cap -> `400 Monitor limit reached (20)`; duplicate (user, url) -> `409 You already monitor this URL`.

#### POST `/monitors`

Body: editable fields. Creates with `currentStatus=unknown`, `isActive=true`, `nextCheckAt=now`. Success `201`: `{ "data": { "monitor": { ... } } }`. Errors: `400` (validation, SSRF, cap), `409` duplicate.

#### GET `/monitors`

Query: optional `status` = `up` | `down` | `unknown` | `paused` (filters the returned list only). Invalid value: `400 status must be one of up, down, unknown, paused`. Sort: newest created first. Success `200`:

```json
{ "data": { "monitors": [ { "id": "6660aa...", "name": "My API", "currentStatus": "up", "isActive": true, "uptime24h": 99.65, "...": "other Monitor fields" } ],
  "summary": { "total": 3, "up": 2, "down": 1, "unknown": 0, "paused": 0 } } }
```

`summary` is always computed over ALL the user's monitors, ignoring the filter. Counting: `paused` = `!isActive`; `up`/`down`/`unknown` = active monitors with that `currentStatus`. `total` = sum of the four. Uptime for all monitors comes from ONE aggregation (Section 4.5).

#### GET `/monitors/:id`

Success `200`: `{ "data": { "monitor": { ... } } }`. Errors: common.

#### PUT `/monitors/:id`

Full update of the editable fields. Omitted optional fields reset to their defaults (PUT semantics). If `url` or `intervalMinutes` changed, `nextCheckAt=now`. `currentStatus` and history are kept. Success `200`: monitor. Errors: `400` (validation, SSRF), `404`, `409`.

#### DELETE `/monitors/:id`

Deletes the monitor, then its results. Success `204`. Errors: `404`.

#### PATCH `/monitors/:id/toggle`

No body. Flips `isActive`. On resume: `nextCheckAt=now`. Success `200`: monitor. Errors: `404`.

#### GET `/monitors/:id/results`

| Query | Rule | Default |
| --- | --- | --- |
| `range` | `24h`, `7d`, `30d` | `24h` |
| `view` | `chart` or `list` | `chart` |
| `page`, `limit` | `list` only; integers, `page>=1`, `1<=limit<=100` | `1`, `20` |

`view=chart` returns points sorted by time ascending. The service loads the range with a lean query (`select('status responseTimeMs checkedAt')`). If there are more than 500 up checks it keeps every k-th up check (k = ceil(upChecks / 500)) and ALWAYS keeps every down check. Worst case: 500 up points plus the number of down checks in the range.

```json
{ "data": { "range": "30d", "sampled": true, "points": [
  { "t": "2026-12-10T09:00:00.000Z", "responseTimeMs": 182, "status": "up" },
  { "t": "2026-12-10T09:01:00.000Z", "responseTimeMs": null, "status": "down" } ] } }
```

Point rules: `t` is the check time; `responseTimeMs` is the stored value or `null`; `sampled` is `true` when any up checks were dropped.

`view=list` returns raw checks, newest first:

```json
{ "data": { "items": [ { "id": "6661bb...", "status": "down", "statusCode": null, "responseTimeMs": null, "error": "timeout", "checkedAt": "2026-12-11T09:25:00.000Z" } ],
  "page": 1, "limit": 20, "total": 288, "totalPages": 15 } }
```

Errors: `400` (bad range, view, page or limit), `404`.

#### GET `/monitors/:id/stats`

Query: `range`. Formulas in Section 6.8.

```json
{ "data": { "range": "24h", "totalChecks": 288, "upChecks": 286, "downChecks": 2, "uptimePct": 99.31,
  "avgResponseTimeMs": 214, "minResponseTimeMs": 98, "maxResponseTimeMs": 1204 } }
```

No data: `totalChecks: 0`, `upChecks: 0`, `downChecks: 0`, and `uptimePct`, `avgResponseTimeMs`, `minResponseTimeMs`, `maxResponseTimeMs` are all `null`. Errors: `400` bad range, `404`.

#### POST `/monitors/:id/check`

Runs one check now (works on paused monitors; does not change `isActive` or `nextCheckAt` for paused ones; for active ones `nextCheckAt` is set to now + interval - 5 s (same drift rule as Section 6.1)). Cooldown: before running, the service atomically claims the check with `findOneAndUpdate` on the owned monitor, setting `lastManualCheckAt = now` only if it is null or at least 10 seconds old.The service first loads the monitor with `getOwnedMonitor` (404 if missing or foreign) and only then performs the claim, so a `null` claim result always means the cooldown is active (429). If nothing is claimed, the response is `429 Please wait 10 seconds between manual checks`. Success `200` (even when the target is down, because the check itself ran):

```json
{ "data": { "result": { "id": "6661bb...", "status": "up", "statusCode": 200, "responseTimeMs": 143, "error": null, "checkedAt": "..." },
  "monitor": { "id": "6660aa...", "currentStatus": "up", "...": "..." } } }
```

Errors: `404`, `429`.

## 6. Check Engine Design

### 6.1 Scheduler algorithm (runs every minute at second 0)

1. Cron fires (`* * * * *`). If `isRunning` is true, log `tick skipped` and return. Else set `isRunning = true`.
2. `tickStart = new Date()`.
3. Select due monitors: `Monitor.find({ isActive: true, nextCheckAt: { $lte: tickStart } }).sort({ nextCheckAt: 1 }).limit(200)`. Oldest overdue first; anything beyond 200 waits for the next tick.
4. Split the list into batches of 10.
5. For each batch (sequentially): `await Promise.allSettled(batch.map(m => runCheck(m, tickStart)))`.
6. `runCheck` never throws: it wraps everything in try/catch and logs errors (failure isolation).
7. Log one line: `tick done: due=N up=U down=D errors=E ms=T`.
8. Finally (always): `isRunning = false`.

**Drift rule:** after each scheduled check, `nextCheckAt = tickStart + intervalMinutes * 60000 - 5000`. The 5 s tolerance guarantees the monitor is picked on the tick exactly N minutes later even if a tick starts a little late. Without it a monitor would slip to N+1 minutes.

### 6.2 `checker.service` contract

- `check(monitor)` -> `{ status, statusCode, responseTimeMs, error }` (pure network logic, no DB writes, easy to unit test with a mocked axios).
- `runCheck(monitor, tickStart)` (in `scheduler.service`) calls `check`, then persists (Section 6.6).
- `manualCheck(monitor)` (in `monitor.service`) calls the same `check` and the same persistence function.

### 6.3 Request policy

| Setting | Value |
| --- | --- |
| Timeout | `CHECK_TIMEOUT_MS` (default 10000). One deadline for the whole attempt, including redirects, set with `AbortSignal.timeout`. An abort surfaces from axios as a cancel error (ERR\_CANCELED), not as a timeout code, so the checker decides: if signal.aborted is true when an error is caught, the result is error = timeout, whatever the error code. |
| Method | Always GET. |
| Headers | `User-Agent: PingPulse/1.0`. Nothing else. |
| Body | Not downloaded. Use `responseType: 'stream'`, then `destroy()` the stream once headers arrive. Do not rely on `maxContentLength`: axios ignores it for stream responses, so destroying the stream is the real protection. |
| `validateStatus` | `() => true` so HTTP 4xx/5xx are results, not exceptions. |
| Redirects | `maxRedirects: 0`; follow manually, max **5** hops, only 301, 302, 303, 307, 308 with a `Location` header. Resolve relative `Location` against the current URL. Only `http:` and `https:` allowed. Run the SSRF guard on every hop. More than 5: `error = too_many_redirects`. |
| Retry | If the first attempt ends in a **network error or timeout** (not an HTTP status), wait 2 s and try once more. The second attempt's outcome is stored. HTTP responses are never retried. Deterministic failures (blocked\_address, too\_many\_redirects) are never retried either. |
| Response time | Milliseconds from request start to receipt of response headers, measured on the final hop's attempt chain (all redirect hops included). Only the final attempt is measured; earlier failed attempts and the retry wait are excluded. |

Worst case duration of one check: 10 s + 2 s + 10 s = 22 s. Manual check on the UI must tolerate this (spinner, no client timeout under 30 s).

### 6.4 Deciding up or down

| Outcome | `status` | `statusCode` | `error` |
| --- | --- | --- | --- |
| Final status in 200-299 | `up` | code | `null` |
| Final status exists but is not 2xx | `down` | code | `unexpected_status` |
| Deadline exceeded | `down` | `null` | `timeout` |
| DNS lookup failed | `down` | `null` | `dns_error` |
| Connection refused or reset | `down` | `null` | `connection_refused` |
| Blocked address on any hop | `down` | `null` | `blocked_address` |
| More than 5 redirects | `down` | `null` | `too_many_redirects` |
| Any other axios error | `down` | `null` | `network_error` |

The `status` is judged on the FINAL response after redirects. `lastError` on the monitor copies `error` (or `null` when up).

### 6.5 Concurrency and failure isolation

- Max 10 simultaneous checks (batches). Batches run one after another.
- Every `runCheck` has its own try/catch; `Promise.allSettled` is a second safety net.
- `isRunning` prevents overlapping ticks. A slow tick delays the next one rather than doubling the load.
- Capacity note: 200 monitors = 20 batches. With every target timing out at 22 s that is 440 s, longer than one tick, so later ticks are skipped and overdue monitors are served oldest first. Acceptable for this scale and documented in limitations.
- A DB failure while saving is logged and the tick continues; the monitor keeps its old `nextCheckAt` and is retried next tick.
- Unhandled promise rejections and uncaught exceptions are logged by `server.js`; the process exits (Docker restarts it).

### 6.6 Persistence and status change detection

For each finished check (scheduled or manual), in this order:

1. `prev = monitor.currentStatus`.
2. `changed = prev !== newStatus`.
3. Update the monitor with a conditional write: `Monitor.findOneAndUpdate({ _id }, { currentStatus, lastCheckedAt: now, lastError, nextCheckAt (scheduled or active-manual only), ...(changed && { lastStatusChangeAt: now }) })`.
4. If it returns `null`, the monitor was deleted mid-check: discard the result, do not insert a `CheckResult`.
5. Otherwise `CheckResult.create({ monitor, status, statusCode, responseTimeMs, error, checkedAt: now })`.
6. If `changed` and `prev !== 'unknown'` and alerts are enabled: call `notifier.send(...)` (stretch). The first ever check (unknown -> up or down) never alerts.

### 6.7 Alert flow (stretch)

- Enabled only when `DISCORD_WEBHOOK_URL` is set. One global webhook (per-user webhooks are out of scope).
- Triggers: `up -> down` (title `DOWN: <name>`, includes `url` and `error`) and `down -> up` (title `RECOVERED: <name>`, includes downtime duration = `now - previous lastStatusChangeAt`, read from the monitor BEFORE the conditional write in 6.6 overwrites it).
- `POST` the webhook JSON with a 5 s timeout, wrapped in try/catch, not awaited by the check. A failed alert is logged and never affects check results.
- No flap protection (2-failure rule) in MVP. The single retry on network errors absorbs most blips. Listed in limitations.

### 6.8 Uptime and latency formulas

All computed over `checkedAt >= now - range` (24h, 7d, 30d).

```js
uptimePct = totalChecks === 0 ? null : round2((upChecks / totalChecks) * 100)
// round2(x) = Math.round(x * 100) / 100
avgResponseTimeMs = upLatencies.length === 0 ? null : Math.round(sum(upLatencies) / upLatencies.length)
minResponseTimeMs = upLatencies.length === 0 ? null : Math.min(...upLatencies)
maxResponseTimeMs = upLatencies.length === 0 ? null : Math.max(...upLatencies)
```

`upLatencies` = `responseTimeMs` of checks with `status = 'up'` and non-null time. Down checks are excluded from latency stats (a timeout is not a fast or slow response) but remain in the chart as red markers with `null` or recorded latency.

| Edge case | Result |
| --- | --- |
| No checks in range | all stats `null`, counts 0; UI shows `N/A` |
| One check, up | `uptimePct = 100`, min = max = avg = that latency |
| One check, down | `uptimePct = 0`, latency stats `null` |
| Monitor paused for part of the range | Uptime counts checks only, not wall-clock time; paused time is simply absent |
| Monitor created 2 hours ago, range 30d | Computed from the 2 hours of data; no padding |

Documented limitation: uptime is check-based, so it is accurate to the check interval, not to the second.

### 6.9 SSRF protection (`utils/ssrfGuard.js`)

Users control URLs the server requests, so every outgoing request goes through the guard.

**Blocked ranges** (implemented with Node's built-in `net.BlockList`, no dependency):

| Family | Blocked |
| --- | --- |
| IPv4 | `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`, `127.0.0.0/8`, `169.254.0.0/16` (cloud metadata), `172.16.0.0/12`, `192.0.0.0/24`, `192.168.0.0/16`, `198.18.0.0/15`, `224.0.0.0/4`, `240.0.0.0/4` |
| IPv6 | `::` and `::1`, `fc00::/7`, `fe80::/10`, `ff00::/8`, `64:ff9b::/96` |
| IPv4-mapped IPv6 (`::ffff:a.b.c.d`) | Unwrap to the IPv4 address and test it against the IPv4 list |

**Algorithm:**

1. **At create/update:** `assertPublicUrl(url)` parses the URL; if the hostname is an IP literal, test it; otherwise `dns.lookup(host, { all: true })` and reject if ANY returned address is blocked. A hostname that fails to resolve is allowed (see workflow 2.3).
2. **At check time, every hop:** run `assertPublicUrl` again (catches IP literals and a changed DNS record).
3. **Not implemented (accepted risk): DNS pinning.** The request is made with axios defaults, so the connection re-resolves the hostname after the guard has checked it. A hostname that changes its DNS answer in that gap could bypass the guard. Documented in the README limitations.
4. **Redirects:** each `Location` target repeats step 2.
5. **Escape hatch for local development:** env `ALLOW_PRIVATE_TARGETS=true` skips the guard. It defaults to `false`, is rejected as a value in production (`NODE_ENV=production` plus `true` makes the server refuse to start), and tests that need it set it explicitly.
6. Any block produces `error = blocked_address` for checks and `400` for API calls.

Residual risk (README): any port is allowed, so a public host's unusual ports can be probed; response bodies are never returned to the user, which limits information leakage. DNS rebinding between the check and the connection is an accepted, documented risk (no connection pinning).

## 7. Security

### 7.1 Authentication

| Topic | Decision |
| --- | --- |
| Password hashing | `bcrypt` (implemented with the `bcryptjs` package), cost factor 10; passwords limited to 72 chars. Only `passwordHash` is stored. |
| Login timing | If the email is unknown, still run `bcrypt.compare` against a fixed dummy hash so response time does not reveal which emails exist. |
| JWT | HS256, signed with `JWT_SECRET`. Payload: `{ sub: <userId>, iat, exp }` and nothing else (no email, no role). |
| Expiry | `JWT_EXPIRES_IN` default `7d`. No refresh tokens and no server-side revocation (limitation). |
| Secret rules | `JWT_SECRET` at least 32 chars; the server refuses to start if it is missing, or equals `change-me` when `NODE_ENV=production`. |
| Client storage | `localStorage` key `pingpulse_token`. Trade-off: readable by injected JavaScript (XSS) but immune to CSRF and trivial to attach as a header. Mitigation: React escapes output, no `dangerouslySetInnerHTML`, a CSP header in nginx.conf. Upgrade path: httpOnly + SameSite cookie with CSRF token. |
| Auth middleware | `auth(req, res, next)`: parse header, `jwt.verify`, set `req.user = { id: payload.sub }`. Does not query the DB; `GET /auth/me` and every `:id` route naturally 401/404 for deleted users. |

### 7.2 Authorization

- Every monitor query includes the owner: `Monitor.findOne({ _id: id, user: req.user.id })`. This lives in ONE service helper, `getOwnedMonitor(id, userId)`, used by every `:id` route; it throws `ApiError(404, 'Monitor not found')` for malformed ids, missing monitors and other users' monitors.
- Results, stats and manual checks load the monitor through `getOwnedMonitor` first, then query `CheckResult` by that monitor's id.
- 404 instead of 403 prevents id enumeration.
- `user` is never accepted from the request body.

### 7.3 Hardening middleware

| Control | Setting |
| --- | --- |
| `helmet` | Defaults on. The API returns JSON only, so the default CSP is fine. |
| `cors` | `origin: CLIENT_ORIGIN` (single origin from env), methods `GET,POST,PUT,PATCH,DELETE`, headers `Content-Type, Authorization`, `credentials: false`. |
| Body size | `express.json({ limit: '10kb' })`. |
| Auth rate limit | `express-rate-limit`: `register` and `login`, 10 requests per 15 minutes per IP. 429 with the standard envelope. |
| General rate limit | All `/api` routes, 100 requests per minute per IP. |
| Manual check cooldown | 10 s per monitor via `lastManualCheckAt`, claimed atomically (Section 5.4). No in-memory state. |
| Proxy | In production `app.set('trust proxy', 1)` so rate limiting sees the real client IP behind Render. |
| NoSQL injection | Validators require `isString()` on `email`, `password`, `name`, `url` so objects like `{ "$gt": "" }` are rejected before reaching Mongoose. Queries use only validated values. No extra package. |
| XSS | Output is escaped by React. Names and URLs are stored as typed and rendered as text only. |
| Secrets | `.env` is git-ignored; only `.env.example` is committed; CI uses dummy secrets; logs never contain passwords, tokens or `Authorization` headers. |
| Dependencies | `npm audit --audit-level=high` runs in CI (non-blocking warning for MVP). Every dependency is listed in the README with its reason. |

### 7.4 Threat list

| # | Threat | Mitigation |
| --- | --- | --- |
| T1 | **SSRF** to internal services or cloud metadata | Section 6.9: blocklist, DNS resolution check at create and on every hop, per-hop redirect checks (no connection pinning; rebinding risk documented) |
| T2 | Brute-force or credential stuffing on login | 10 attempts per 15 min per IP; bcrypt cost; uniform error and timing |
| T3 | IDOR (reading or editing another user's monitor) | `getOwnedMonitor` everywhere; 404 for foreign ids; tested (US-12) |
| T4 | NoSQL operator injection | `isString()` validators; no raw `req.body` passed to queries |
| T5 | XSS stealing the token | React escaping, nginx CSP header, no HTML injection, 7-day token expiry |
| T6 | PingPulse used to flood a third party | 1-minute minimum interval, 20 monitors per user, one request per check, GET only |
| T7 | Resource exhaustion by slow or huge responses | 10 s deadline, stream destroyed after headers, batches of 10 |
| T8 | Account enumeration | Login uniform; registration reveals existing emails (accepted trade-off for usability, mitigated by rate limiting) |
| T9 | JWT secret leak or weak secret | 32-char minimum, startup check, env only |
| T10 | Information leakage in errors | Central handler hides stack and internals in production; Mongoose messages mapped to clean text |
| T11 | Storage exhaustion by spam accounts | Registration rate limit, 30-day TTL, per-user monitor cap |
| T12 | Vulnerable dependencies | `npm audit` in CI, minimal dependency list |
| T13 | Discord webhook URL abuse | Stored only in server env, never sent to the client, never logged |
| T14 | CSRF | Not applicable: token is sent in a header, not a cookie |

## 8. Frontend Design

### 8.1 Route map

| Path | Page | Access | Rule |
| --- | --- | --- | --- |
| `/login` | `Login` | public | Logged-in users are redirected to `/` |
| `/register` | `Register` | public | Logged-in users are redirected to `/` |
| `/` | `Dashboard` | protected |  |
| `/monitors/:id` | `MonitorDetail` | protected |  |
| `*` | `NotFound` | public | Link back to `/` |

`ProtectedRoute`: while `AuthContext.loading` is true render a full-page spinner; if there is no user, `<Navigate to="/login" state={{ from: location }} replace />`. On app start, if a token exists in localStorage, `AuthContext` calls `GET /auth/me` once; success sets `user`, 401 clears the token.

### 8.2 Wireframes (ASCII)

**Dashboard `/`**

```
+--------------------------------------------------------------+
| PingPulse                                   Asha  [Logout]   |
+--------------------------------------------------------------+
| Total 5 | Up 3 | Down 1 | Unknown 0 | Paused 1   [+ Add monitor] |
| Filter: [All v]                                              |
| +--------------------+ +--------------------+ +-------------+ |
| | My API   [UP]      | | Blog     [DOWN]    | | Shop [PAUSED]| |
| | https://api...     | | https://blog...    | | https://...  | |
| | Uptime 24h: 99.7%  | | Uptime 24h: 87.2%  | | Uptime: 100% | |
| | Checked 2 min ago  | | Error: timeout     | | Checked 1d   | |
| +--------------------+ +--------------------+ +-------------+ |
+--------------------------------------------------------------+
```

**Detail `/monitors/:id`**

```
< Back   My API  [UP]                [Check now] [Edit] [Pause] [Delete]
https://api.example.com/health   every 5 min
Range: (24h) (7d) (30d)
+--------------------------------------------------------------+
|  latency (ms) line chart, red dots where checks failed       |
+--------------------------------------------------------------+
| Uptime 99.31% | Avg 214 ms | Min 98 ms | Max 1204 ms | Checks 288 |
| Recent checks:  Time | Status | Code | Latency | Error         |
|                 ...20 rows...        [Prev] Page 1 of 15 [Next]|
+--------------------------------------------------------------+
```

**Login / Register**: centered card, fields stacked, primary button, link to the other page, error banner above the button.

**Monitor form (modal)**: Name, URL, Interval (select), [Cancel] [Save].

### 8.3 Component tree

```
App (Router)
├─ AuthProvider (context)
│  ├─ Login, Register
│  ├─ ProtectedRoute
│  │  ├─ Navbar
│  │  ├─ Dashboard -> SummaryBar, StatusFilter, MonitorCard[], MonitorFormModal
│  │  └─ MonitorDetail -> StatusBadge, RangeSelector, LatencyChart, StatsPanel,
│  │                      RecentChecksTable, MonitorFormModal, ConfirmDialog
│  └─ NotFound
└─ shared: StatusBadge, Spinner, ErrorMessage, EmptyState, Modal
```

| Component | Props | Local state | Responsibility |
| --- | --- | --- | --- |
| `AuthProvider` | `children` | `user`, `token`, `loading` | login, register, logout, restore session; exposes via `useAuth()` |
| `ProtectedRoute` | `children` | - | gate described in 8.1 |
| `Dashboard` | - | `monitors`, `summary`, `filter`, `loading`, `error`, `showForm` | fetch + poll list, open create form |
| `SummaryBar` | `summary` | - | show counts |
| `MonitorCard` | `monitor` | - | whole card links to `/monitors/:id` |
| `StatusBadge` | `status`, `isActive` | - | text + color: Up, Down, Unknown, Paused |
| `MonitorForm` | `initial`, `onSubmit(values)`, `onCancel`, `submitting`, `serverError` | `values`, `errors` | client validation (8.6), field errors |
| `MonitorDetail` | - | `monitor`, `stats`, `chart`, `list`, `range`, `page`, per-panel `loading/error`, `checking` | fetch, poll, actions (check, toggle, edit, delete) |
| `LatencyChart` | `points`, `range` | - | Recharts, see 8.7 |
| `StatsPanel` | `stats` | - | show values, `N/A` for `null` |
| `RecentChecksTable` | `items`, `page`, `totalPages`, `onPage` | - | paginated table |
| `ConfirmDialog` | `title`, `message`, `onConfirm`, `onCancel` | - | delete confirmation |

### 8.4 API client, auth and polling

- `api/client.js`: one axios instance, `baseURL = import.meta.env.VITE_API_URL`. Request interceptor adds `Authorization: Bearer <token>` from localStorage. Response interceptor: on 401 from any URL except `/auth/login` and `/auth/register`, remove the token and `window.location.assign('/login')`.
- `api/auth.js`: `register`, `login`, `getMe`. `api/monitors.js`: `listMonitors(status)`, `getMonitor`, `createMonitor`, `updateMonitor`, `deleteMonitor`, `toggleMonitor`, `getChart(id, range)`, `getChecks(id, range, page, limit)`, `getStats(id, range)`, `runCheck(id)`. Each returns `response.data.data`.
- `utils/getErrorMessage(err)`: returns `err.response.data.error.message`, or `Cannot reach the server` when there is no response. `utils/getFieldErrors(err)` turns `details` into `{ field: message }`.
- `hooks/usePolling(fn, ms)`: calls `fn` immediately, then every `ms` (30000); clears the interval on unmount; skips ticks while `document.hidden` and calls `fn` once when the tab becomes visible again.
- Polling pages show the spinner only on the FIRST load. A failed background refresh keeps the old data and shows a small banner `Could not refresh. Retrying...`.
- The token is also synced across tabs through the `storage` event (logout in one tab logs out all).

### 8.5 Loading, empty and error states

| View | Loading | Empty | Error |
| --- | --- | --- | --- |
| Dashboard list | Spinner `Loading monitors...` | `No monitors yet` + `Add your first monitor` button; with a filter: `No monitors match this filter` | `Could not load monitors` + Retry |
| Detail header | Spinner | - | 404: `Monitor not found` + link home; other: message + Retry |
| Chart | Placeholder box same height | `No checks in this range yet` | `Could not load chart` + Retry |
| Stats | Dashes | all `N/A` | `Could not load stats` |
| Recent checks | Spinner | `No checks yet` | `Could not load checks` |
| Forms | Submit disabled with `Saving...` | - | Field errors under inputs; non-field error in a `role="alert"` banner |
| Manual check | Button `Checking...` (up to \~25 s) | - | 429: `Please wait 10 seconds between manual checks` |

### 8.6 Form validation (client rules mirror Section 9)

The client repeats the server rules from Section 9.1 for: name length, email format, password 8-72, confirm-password match (client only), URL scheme/length/credentials, interval in list. Validation runs on submit and on blur; server field errors from `details` are shown under the matching input. The server is the authority; client checks only save a round trip.

### 8.7 Chart specification

- Library: Recharts `ResponsiveContainer` (width 100%, height 300, 240 on mobile) with `LineChart`.
- Data shape produced by `buildChartData(points)`: `{ time: Date.parse(t), responseTimeMs, status, downMarker }` where `downMarker = status === 'down' ? 0 : null`.
- X axis: numeric `time`, `type="number"`, domain `dataMin` to `dataMax`, tick format `HH:mm` for 24h and `MMM d` for 7d and 30d (local time, `Intl.DateTimeFormat`).
- Y axis: `responseTimeMs`, domain `[0, 'auto']`, unit `ms`.
- Line 1: `responseTimeMs`, blue, no dots, `connectNulls={false}` so missing data shows as a gap.
- Line 2: `downMarker`, `stroke="none"`, red filled dots (r=4) on the baseline. Failed checks therefore appear as red dots even when no latency exists.
- Tooltip: local time; `Latency: 214 ms` or `No response`.
- Empty data: replace the chart with the empty message (8.5). Range change refetches with the new `range`.
- Accessibility: wrapper has `role="img"` and an `aria-label` such as `Latency chart for the last 24 hours, average 214 ms, 2 failed checks`.

### 8.8 Accessibility and responsive behavior

- Every input has a `<label>`; errors use `aria-describedby`; banners use `role="alert"`.
- Status is shown as text and icon as well as color. Contrast at least 4.5:1.
- Modals: `role="dialog"`, `aria-modal="true"`, focus moves to the first field, Esc closes, focus returns to the trigger.
- All actions are real `<button>` or `<a>` elements, reachable by keyboard, with visible focus rings.
- Layout: monitor grid `repeat(auto-fill, minmax(280px, 1fr))`; below 600 px the navbar stacks and tables scroll horizontally inside a wrapper; touch targets at least 44 px.

## 9. Validation and Error Handling

### 9.1 Validation rules (server messages; the client reuses the same text)

| Field | Rule | Message | Where |
| --- | --- | --- | --- |
| `name` (user) | string, 1-50 | `Name must be 1-50 characters` | register |
| `email` | string, valid format, max 254 | `Enter a valid email address` | register, login |
| `password` (register) | string, 8-72 | `Password must be 8-72 characters` | register |
| `password` (login) | non-empty string | `Password is required` | login |
| `name` (monitor) | string, 1-60 after trim | `Name must be 1-60 characters` | create, update |
| `url` | string, starts `http://` or `https://`, parseable | `URL must start with http:// or https://` | create, update |
| `url` length | max 2048 | `URL must be 2048 characters or fewer` | create, update |
| `url` credentials | no username or password | `URL must not contain credentials` | create, update |
| `url` SSRF | public address only | `URL points to a private or blocked address` | create, update (service) |
| `intervalMinutes` | integer in 1, 5, 10, 30, 60 | `Interval must be one of 1, 5, 10, 30, 60` | create, update |
| monitor cap | max 20 per user | `Monitor limit reached (20)` | create (service) |
| duplicate | unique (user, url) | `You already monitor this URL` | create, update (409) |
| `range` | 24h, 7d, 30d | `range must be one of 24h, 7d, 30d` | stats, results |
| `view` | chart or list | `view must be chart or list` | results |
| `page` / `limit` | ints, page >= 1, 1 <= limit <= 100 | `page must be 1 or more`, `limit must be between 1 and 100` | results list |
| `status` filter | up, down, unknown, paused | `status must be one of up, down, unknown, paused` | list |

All string fields also require `isString()` (blocks operator objects). Validation errors are returned together (all failing fields), not one at a time.

### 9.2 Error classes and central handler

- `ApiError(statusCode, message, details)` extends `Error`; services throw it for expected failures. Unknown errors become 500.
- `asyncHandler(fn)` forwards rejected promises to `next`.
- `errorHandler(err, req, res, next)` (4 arguments, registered last) maps errors in this order:

| Source | Status | Message |
| --- | --- | --- |
| `ApiError` | its own | its own (+ `details`) |
| Express validation (`validate` middleware) | 400 | `Validation failed` + `details` |
| Mongoose `ValidationError` | 400 | `Validation failed` + details from `err.errors` |
| Mongoose `CastError` on `_id` | 404 | `Monitor not found` |
| Other `CastError` | 400 | `Invalid value for <path>` |
| Mongo duplicate key (`err.code === 11000`) | 409 | `Email already registered` if `keyPattern.email`, else `You already monitor this URL` |
| `JsonWebTokenError`, `TokenExpiredError` | 401 | `Invalid or expired token` |
| `err.type === 'entity.parse.failed'` | 400 | `Invalid JSON body` |
| `err.type === 'entity.too.large'` | 413 | `Request body too large` |
| anything else | 500 | `Internal server error` |

In non-production the 500 body adds `error.stack` for debugging; in production never. Password hashes are excluded by `select: false` and `toJSON`.

### 9.3 Logging

A small `utils/logger.js` wraps `console` with `info`, `warn`, `error` and an ISO timestamp. A request-log middleware writes `METHOD path status ms` after each response. 4xx are `warn` without stack; 5xx are `error` with stack. The scheduler logs one summary line per tick. Never log request bodies, passwords, tokens or the Discord URL. Logging is silent when `NODE_ENV=test`. No logging dependency.

## 10. Testing Plan

### 10.1 Test pyramid

| Layer | Share | Tools | Scope |
| --- | --- | --- | --- |
| Unit | \~40% | Jest, `nock` | checker decisions, `ssrfGuard`, stats math, error handler mapping |
| Integration | \~55% | Jest, Supertest, `mongodb-memory-server` | full HTTP + real Mongoose against an in-memory DB; scheduler `runDueChecks` |
| Manual / E2E | \~5% | browser | checklist in 10.5. No automated browser tests in MVP. |

Frontend: no automated tests in MVP (stretch: one Vitest test for `buildChartData`).

### 10.2 Setup and mocking

- Jest in ESM mode: script `"test": "node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand"` (this form works on Windows, macOS and Linux; no cross-env needed).
- `tests/setup.js`: `beforeAll` start `MongoMemoryServer` and connect Mongoose, then call `Model.init()` on User, Monitor and CheckResult so unique and TTL indexes exist; `afterEach` empty all collections with `deleteMany` (never drop them); `afterAll` disconnect and stop. Set env (`JWT_SECRET`, `CHECK_RETRY_DELAY_MS=0`, `CHECK_TIMEOUT_MS=300`, `AUTH_RATE_LIMIT_MAX=1000`, `GENERAL_RATE_LIMIT_MAX=10000`) before the app is imported.GENERAL\_RATE\_LIMIT\_MAX=10000) before the app is imported.
- Outbound HTTP is mocked with **`nock`** (dev dependency; it works with axios on Node and avoids fragile ESM module mocking). `nock.disableNetConnect()` in setup so tests can never hit the real network.
- Because nock bypasses real DNS, checker tests run with `config.allowPrivateTargets = true`; SSRF behavior is tested separately in `ssrfGuard` tests and in blocked-URL API tests with the guard on (IP-literal URLs need no DNS). For C11 (guard on), use a public IP literal such as http://93.184.216.34/ as the start URL in nock and have it redirect to the blocked address. Never use fake hostnames with the guard on, because the guard does a real DNS lookup.
- `app.js` exports a factory `createApp(overrides)` that builds and returns the Express app without listening; `overrides` can set limits such as `authRateLimitMax` (used by A11). `server.js` calls `createApp()` with env values. Supertest imports `createApp` directly. The scheduler exposes `runDueChecks(now)` so tests never wait for cron.
- Helper `tests/helpers.js`: `createUser()`, `authHeader(user)`, `createMonitor(user, overrides)`, `seedResults(monitor, [{ status, ms, minutesAgo }])`.

### 10.3 Test cases

Each row: setup + action, expected result. IDs are referenced by the progress tracker.

**Auth**

| ID | Setup and action | Expected |
| --- | --- | --- |
| A1 | POST register with valid body | 201; token present; user has no `passwordHash`; stored hash is not the password |
| A2 | Register twice, second email in different case | 409 `Email already registered` |
| A3 | Register with short password, bad email, missing name | 400; `details` lists each field |
| A4 | Register with `email: { "$gt": "" }` | 400 |
| A5 | Login with correct credentials | 200; token decodes with `sub` = user id |
| A6 | Login wrong password | 401 `Invalid email or password` |
| A7 | Login unknown email | 401 with the identical message |
| A8 | GET `/auth/me` with valid token | 200 user |
| A9 | GET `/auth/me` without token | 401 `Authentication required` |
| A10 | `/auth/me` with garbage token and with expired token | 401 `Invalid or expired token` |
| A11 | With a separate app instance built with AUTH\_RATE\_LIMIT\_MAX=10, send 11 login requests in a row | 11th returns 429 |

**Monitors**

| ID | Setup and action | Expected |
| --- | --- | --- |
| M1 | Create with name + url only | 201; default interval 5, `currentStatus` unknown, `nextCheckAt` about now |
| M2 | Create with `ftp://x`, interval 2, empty name | 400 with details for each |
| M3 | Guard on; create `http://127.0.0.1`, `http://169.254.169.254`, `http://[::1]` | 400 `URL points to a private or blocked address` |
| M4 | Create the same url twice | second 409 "You already monitor this URL" |
| M5 | 20 monitors exist, create one more | 400 `Monitor limit reached (20)` |
| M6 | User A has 2, user B has 1; A lists | 2 items; `summary.total` 2 |
| M7 | Seed 3 up + 1 down in last 24h; list | `uptime24h` 75; monitor with no results `null` |
| M8 | List with `status=down`; with `status=bad` | filtered list, summary unchanged; 400 |
| M9 | GET own monitor | 200 |
| M10 | GET another user's monitor | 404 `Monitor not found` |
| M11 | GET `/monitors/not-an-id` | 404 |
| M12 | PUT new name and interval 10 | 200; `nextCheckAt` reset to about now; `currentStatus` and history kept |
| M13 | PUT another user's monitor | 404; data unchanged |
| M14 | Seed results; DELETE | 204; monitor and its results gone |
| M15 | DELETE another user's monitor | 404; monitor and results still exist |
| M16 | PATCH toggle twice | pause then resume; resume sets `nextCheckAt` about now |
| M17 | nock 200; POST check | 200; result stored; `currentStatus` up; `lastStatusChangeAt` set |
| M18 | POST check twice within 10 s | second 429 `Please wait 10 seconds between manual checks` |
| M19 | Paused monitor; POST check | 200; `isActive` still false |
| M20 | Call every monitor route without a token | all 401 |

**Checker (unit, nock)**

| ID | Setup and action | Expected |
| --- | --- | --- |
| C1 | Target replies 200 | `up`, `statusCode` 200, `responseTimeMs` >= 0, `error` null |
| C2 | 404 | `down`, `unexpected_status` |
| C3 | 301 without a Location header | `down`, `unexpected_status` |
| C4 | 500 once | `down`; target called once (no retry on HTTP status) |
| C5 | Reply delayed past timeout on both attempts | `down`, `timeout`; target called twice |
| C6 | `ECONNREFUSED` both attempts | `down`, `connection_refused` |
| C7 | First attempt error, second 200 | `up` |
| C8 | `ENOTFOUND` | `down`, `dns_error` |
| C9 | 301 to a 200 page | `up`, final status 200 |
| C10 | 6 chained redirects | `down`, `too_many_redirects` |
| C11 | Guard on; redirect to `http://169.254.169.254/` | `down`, `blocked_address` |
| C12 | Any check | nock sees a GET request with header `User-Agent: PingPulse/1.0` |

**SSRF guard (unit)**

| ID | Setup and action | Expected |
| --- | --- | --- |
| S1 | `isBlockedIp` over every blocked range edge (e.g. `10.0.0.1`, `172.31.255.255`, `100.64.0.1`, `fe80::1`, `fc00::1`) | all true |
| S2 | `8.8.8.8`, `93.184.216.34`, `172.32.0.1`, `2606:4700:4700::1111` | all false |
| S3 | `::ffff:127.0.0.1` | true |
| S4 | `assertPublicUrl('http://user:pw@example.com')` | rejects |

**Scheduler**

| ID | Setup and action | Expected |
| --- | --- | --- |
| SC1 | Three monitors: due, not due, paused; `runDueChecks(now)` | exactly one `CheckResult`, for the due one |
| SC2 | Due monitor, interval 5 | `nextCheckAt` = `now + 5 min - 5 s` |
| SC3 | Three due monitors, one target returns a generic network error | all three processed; function resolves; two up, one down |
| SC4 | Up then down: status flips; then stays down | `lastStatusChangeAt` changes only on the flip |
| SC5 | First check (unknown to up) with notifier spy | notifier not called; up to down calls it once |
| SC6 | Monitor deleted between selection and save | no `CheckResult` created, no throw |
| SC7 | Call `runDueChecks` twice concurrently | second returns `skipped` |
| SC8 | 25 due monitors | 25 results stored |

**Stats and results**

| ID | Setup and action | Expected |
| --- | --- | --- |
| ST1 | 3 up + 1 down | `uptimePct` 75; counts 3/1/4 |
| ST2 | No checks | counts 0, all other fields `null` |
| ST3 | One up check; one down check | 100; 0 (latency `null` for the down case) |
| ST4 | Up latencies 100, 200; a down check with 5000 | avg 150, min 100, max 200 |
| ST5 | Check 25 h old, range 24h | excluded |
| ST6 | 2 up, 1 down | `uptimePct` 66.67 |
| ST7 | Chart 24h with 3 checks | raw, ascending, `sampled` false |
| ST8 | Chart 7d with 1,200 seeded checks incl. 3 down | at most 500 up points plus all 3 down points, ascending, `sampled` true |
| ST9 | List view, 45 checks, `limit=20&page=3` | 5 items, newest first, `total` 45, `totalPages` 3 |
| ST10 | `range=1y`; `limit=101`; `view=x` | 400 each |
| ST11 | Stats and results for another user's monitor | 404 |

**Error handler (unit)**

| ID | Setup and action | Expected |
| --- | --- | --- |
| E1 | Duplicate-key error with `keyPattern.email`; with other key | 409 with matching message |
| E2 | Unknown error with `NODE_ENV=production` | 500, no `stack` in body |
| E3 | Malformed JSON body via Supertest | 400 `Invalid JSON body` |

### 10.4 Coverage target

Jest `coverageThreshold`: 80% lines and statements for `src/services`, `src/utils` and `src/middleware`; 70% overall. `server.js` and `config/` are excluded. CI fails below the threshold.

### 10.5 Manual QA checklist

- [ ] Register, log out, log in; refresh keeps the session; deleting the token in DevTools redirects to login
- [ ] Add monitors: a healthy site, a failing endpoint (for example https://httpbin.org/status/500, or your own test route that returns 500), a non-resolving domain, a slow endpoint
- [ ] `http://localhost:3000` is rejected with the blocked-address message
- [ ] Within 1 minute the cards leave `Unknown`; down card shows the error text
- [ ] Detail page: chart, range switch (24h, 7d, 30d), stats, pagination, red markers on failures
- [ ] Pause: badge shows Paused and no new checks appear; Resume: a check appears within a minute
- [ ] Check now works; second click within 10 s shows the cooldown message
- [ ] Edit changes the interval; delete removes the monitor and returns to the dashboard
- [ ] Second account cannot open the first account's monitor URL (shows Not found)
- [ ] Stop the API: the dashboard shows the refresh banner and recovers when it restarts
- [ ] Mobile width (375 px): no horizontal page scroll, forms usable, chart readable
- [ ] `docker compose up --build` from a clean clone works end to end

## 11. DevOps

### 11.1 Added endpoint: health

`GET /api/health` (public, not rate limited, not in the Section 5 list because it is operational): `200 { "data": { "status": "ok" } }` when Mongoose `readyState` is connected; otherwise `503 { "error": { "message": "Database not connected" } }`. Used by Docker and the host platform.

### 11.2 Dockerfiles

| File | Design |
| --- | --- |
| `server/Dockerfile` | Base `node:20-alpine`. Copy `package*.json`, `npm ci --omit=dev`, copy `src/`, `USER node`, `EXPOSE 5000`, `CMD ["node", "src/server.js"]`. `HEALTHCHECK` runs `wget -qO- http://127.0.0.1:5000/api/health` (use `127.0.0.1`, not `localhost`: on Alpine `localhost` can resolve to IPv6 first and the check can fail). |
| `client/Dockerfile` | Stage 1 `node:20-alpine`: `ARG VITE_API_URL`, `npm ci`, `npm run build`. Stage 2 `nginx:alpine`: copy `dist/` and `nginx.conf` (SPA fallback `try_files $uri /index.html`, plus a Content-Security-Policy header such as default-src 'self'; connect-src 'self' \<API origin>; style-src 'self' 'unsafe-inline' (Recharts needs inline styles)).This header applies only to the Docker deployment; on a Render static site, set the same header in Render's static-site Headers settings. `EXPOSE 80`. |
| `.dockerignore` (both) | `node_modules`, `.env`, `.git`, `tests`, `coverage` |

`VITE_API_URL` is baked into the client at build time, so it must be the URL the BROWSER uses (`http://localhost:5000/api`), not the Docker-internal name.

### 11.3 docker-compose.yml design

| Service | Image / build | Ports | Env | Volumes | Healthcheck | Depends on |
| --- | --- | --- | --- | --- | --- | --- |
| `mongo` | `mongo:7` | none published | - | `mongo-data:/data/db` | `mongosh --quiet --eval "db.adminCommand('ping')"` every 10 s | - |
| `server` | build `./server` | `5000:5000` | `MONGO_URI=mongodb://mongo:27017/pingpulse`, `JWT_SECRET=${JWT_SECRET:?set JWT_SECRET}`, `CLIENT_ORIGIN=http://localhost:5173`, `NODE_ENV=production`, `PORT=5000` | - | Dockerfile healthcheck | `mongo` healthy |
| `client` | build `./client` with `VITE_API_URL` arg | `5173:80` | - | - | - | `server` healthy |

Top-level volume `mongo-data`. All services `restart: unless-stopped`. `JWT_SECRET` is read from a root `.env` (git-ignored; `.env.example` provided).

### 11.4 GitHub Actions (`.github/workflows/ci.yml`)

Triggers: `push` and `pull_request` on `main`.

| Job | Steps |
| --- | --- |
| `server-test` | checkout; `actions/setup-node` Node 20 with npm cache; set `MONGOMS_DOWNLOAD_DIR` to a workspace folder and cache that folder with `actions/cache` (the default location is under `node_modules/.cache`, which `npm ci` wipes); in `server/`: `npm ci`, `npm test -- --coverage` (env `JWT_SECRET` set to a 32+ char dummy), `npm audit --audit-level=high` (allowed to fail) |
| `client-build` | checkout; setup Node 20; in `client/`: `npm ci`, `npm run build` |
| `docker-build` | needs both jobs above; `docker compose build` with a dummy `JWT_SECRET` |

Lint is optional and out of the MVP. Pin `MONGOMS_VERSION` to a 7.0.x release so CI and local runs use the same binary.

### 11.5 Environment variables

**Server (`server/.env.example`)**

| Variable | Default | Required | Purpose |
| --- | --- | --- | --- |
| `PORT` | `5000` | no | HTTP port |
| `NODE_ENV` | `development` | no | `production` hides stacks and enforces secret checks |
| `MONGO_URI` | `mongodb://localhost:27017/pingpulse` | yes | Database |
| `JWT_SECRET` | none | yes | 32+ chars |
| `JWT_EXPIRES_IN` | `7d` | no | Token lifetime |
| `CLIENT_ORIGIN` | `http://localhost:5173` | yes | CORS origin |
| `CHECK_TIMEOUT_MS` | `10000` | no | Per-check deadline |
| `CHECK_RETRY_DELAY_MS` | `2000` | no | Wait before the single retry (0 in tests) |
| `ALLOW_PRIVATE_TARGETS` | `false` | no | Dev/test only; startup refuses `true` in production |
| `AUTH_RATE_LIMIT_MAX` | `10` | no | Auth attempts per 15 min per IP. Test setup raises it; the general limiter has its own GENERAL\_RATE\_LIMIT\_MAX (default 100 per minute per IP) |
| `DISCORD_WEBHOOK_URL` | empty | no | Stretch alerts |

**Client (`client/.env.example`)**: `VITE_API_URL` (default `http://localhost:5000/api`, required). **Root `.env` (Compose)**: `JWT_SECRET`.

### 11.6 Local setup

**Without Docker** (Node 20, MongoDB 7 running locally):

1. `cd server && cp .env.example .env`, set `JWT_SECRET`, `npm ci`, `npm run dev` (`node --watch src/server.js`).
2. `cd client && cp .env.example .env && npm ci && npm run dev` -> `http://localhost:5173`.
3. Tests: `cd server && npm test`.

**With Docker**: `cp .env.example .env` (root), set `JWT_SECRET`, run `docker compose up --build` -> app at `http://localhost:5173`, API at `http://localhost:5000/api`.

### 11.7 Deployment options for a demo link

| Option | Pros | Cons |
| --- | --- | --- |
| Render (web service + static site) + MongoDB Atlas M0 | Simple, Git-based deploys, free static hosting | Free web services sleep when idle, which stops the in-process scheduler; Atlas needs the IP allowlist opened |
| Railway (all services) | One dashboard, Mongo plugin | Trial credit only; costs after |
| Small VPS + `docker compose` | Always on, same setup as local | Manual server setup and TLS |
| Screen recording only | Zero cost, no sleeping issue | No live link |

**Recommendation:** Render (API as a paid always-on instance, client as a free static site) with Atlas M0, plus a short screen recording as a backup. Reviewers must see checks running continuously, so avoid a sleeping free instance for the API. Verify current plan limits at deploy time because they change. The always-on option costs money. Free fallback: a free-tier or trial host plus the screen recording; expect gaps in checks while the free instance sleeps, and say so in the README. Set `CLIENT_ORIGIN` to the static site URL and `VITE_API_URL` to the API URL before building the client.

### 11.8 Dependency list

Install the current stable release of the major version shown. Nothing outside this list may be added without a one-line reason (Section 15.1, rule 6). The README must repeat this table.

| Package | Where | Why |
| --- | --- | --- |
| `express` (4.x) | server | HTTP framework |
| `mongoose` (8.x) | server | MongoDB ODM, schemas, indexes |
| `jsonwebtoken` | server | Sign and verify JWTs |
| `bcryptjs` | server | Password hashing (pure JavaScript, no native build) |
| `express-validator` | server | Request validation chains |
| `express-rate-limit` (7.x or later; use the `limit` option, `max` is the old name) | server | Rate limiting |
| `helmet` | server | Security headers for the API |
| `cors` | server | CORS from `CLIENT_ORIGIN` |
| `node-cron` | server | The one-minute scheduler tick |
| `axios` | server and client | Outbound checks (server); API calls (client) |
| `dotenv` | server | Load `.env` in development |
| `jest`, `supertest`, `mongodb-memory-server`, `nock` | server (dev) | Test runner, HTTP assertions, in-memory database, outbound HTTP mocking |
| `react` (18.x), `react-dom`, `react-router-dom` | client | UI and routing |
| `recharts` (2.x) | client | Latency chart |
| `tailwindcss` (4.x), `@tailwindcss/vite` | client | Utility-first styling for the React UI |
| `vite`, `@vitejs/plugin-react` | client (dev) | Build and dev server |

Node built-ins also used (nothing to install): `dns`, `net` (`BlockList`), `AbortSignal`.

## 12. Implementation Plan

### 12.1 Tasks by milestone

Hours include writing the tests listed for the task. Task IDs are used in the progress tracker (Section 15.2).

| ID | Task | Files touched | Depends on | Definition of done | Hrs |
| --- | --- | --- | --- | --- | --- |
| **M1 Setup (2 h)** |  |  |  |  |  |
| T1.1 | Server scaffold: ESM `package.json`, app/server split (`app.js` exports `createApp(overrides)`), env + DB config, logger, `ApiError`, `asyncHandler`, `errorHandler`, 404 handler, `/api/health` | `server/package.json`, `src/app.js`, `src/server.js`, `src/config/*`, `src/utils/*`, `src/middleware/errorHandler.js`, `src/middleware/requestLogger.js` | - | `npm run dev` boots and connects to Mongo; health returns 200; unknown route returns the 404 envelope | 1 |
| T1.2 | Client scaffold: Vite + React Router + axios + Recharts, placeholder pages, base CSS | `client/*` | - | `npm run dev` shows routed placeholders | 0.5 |
| T1.3 | Repo hygiene and test harness: `.gitignore`, `.env.example` files, Jest ESM config, `tests/setup.js`, `tests/helpers.js`, health smoke test | root, `server/tests/*` | T1.1 | `npm test` passes with in-memory Mongo | 0.5 |
| **M2 Auth (3 h)** |  |  |  |  |  |
| T2.1 | `User` model, `validate` middleware, auth validators | `models/User.js`, `middleware/validate.js`, `validators/auth.validators.js` | T1.1 | Invalid input returns 400 with `details` | 0.75 |
| T2.2 | `auth.service` (register, login, dummy-hash compare, JWT sign), controller, routes, auth rate limiter | `services/auth.service.js`, `controllers/auth.controller.js`, `routes/auth.routes.js`, `middleware/rateLimiters.js` | T2.1 | Register and login work in Postman with Section 5.3 responses | 1 |
| T2.3 | `auth` middleware and `GET /auth/me` | `middleware/auth.js` | T2.2 | Protected route rejects missing and bad tokens | 0.5 |
| T2.4 | Auth tests | `tests/auth.test.js` | T2.3 | A1-A11 pass | 0.75 |
| **M3 Monitor CRUD (3.25 h)** |  |  |  |  |  |
| T3.1 | `Monitor` model with indexes | `models/Monitor.js` | T1.1 | Indexes created; defaults per Section 4.3 | 0.5 |
| T3.2 | `ssrfGuard` (`isBlockedIp`, `assertPublicUrl`) and unit tests | `utils/ssrfGuard.js`, `tests/ssrfGuard.test.js` | T1.1 | S1-S4 pass | 0.75 |
| T3.3 | `monitor.service` CRUD, `getOwnedMonitor`, cap and duplicate rules, validators, controller, routes, toggle | `services/monitor.service.js`, `validators/monitor.validators.js`, `controllers/monitor.controller.js`, `routes/monitor.routes.js` | T2.3, T3.1, T3.2 | All Section 5.4 CRUD endpoints behave as specified | 1.25 |
| T3.4 | Monitor tests | `tests/monitor.test.js` | T3.3 | M1-M6, M9-M16 pass | 0.75 |
| **M4 Check engine (3.5 h)** |  |  |  |  |  |
| T4.1 | `CheckResult` model; `checker.service.check` with redirects, retry, SSRF per hop; nock tests | `models/CheckResult.js`, `services/checker.service.js`, `tests/checker.test.js` | T3.2 | C1-C12 pass | 1.25 |
| T4.2 | Persistence function, `scheduler.service` (`runDueChecks`, cron start/stop, overlap guard), graceful shutdown in `server.js` | `services/scheduler.service.js`, `src/server.js`, `tests/scheduler.test.js` | T4.1, T3.1 | SC1-SC8 pass; a real monitor gets checked about every minute | 1.75 |
| T4.3 | Manual check endpoint with 10 s cooldown | `monitor.service.js`, controller, routes | T4.2 | M17-M19 pass | 0.5 |
| **M5 Stats (1.5 h)** |  |  |  |  |  |
| T5.1 | `stats.service`: uptime, latency stats, sampled chart points, paged list | `services/stats.service.js` | T4.1 | Formulas match Section 6.8 | 0.5 |
| T5.2 | Results and stats endpoints; `uptime24h` and `summary` in list | validators, controller, routes | T5.1 | Responses match Section 5.4 examples | 0.5 |
| T5.3 | Stats tests | `tests/stats.test.js` | T5.2 | ST1-ST11, M7, M8, M20 pass | 0.5 |
| **M6 Frontend core (3.5 h)** |  |  |  |  |  |
| T6.1 | API client and modules, `AuthContext`, `ProtectedRoute`, `usePolling`, error helpers | `client/src/api/*`, `context/*`, `hooks/*`, `utils/*` | T2.3 | Login state survives refresh; 401 redirects to login | 1 |
| T6.2 | Login and Register pages with client validation | `pages/Login.jsx`, `pages/Register.jsx` | T6.1 | Flows 2.1 and 2.2 work incl. error messages | 0.75 |
| T6.3 | Dashboard, `SummaryBar`, `MonitorCard`, `StatusBadge`, filter, states | `pages/Dashboard.jsx`, `components/*` | T6.1, T3.3 | US-05 acceptance criteria met; polls every 30 s | 1 |
| T6.4 | `MonitorForm` modal for create and edit | `components/MonitorForm.jsx`, `Modal.jsx` | T6.3 | US-04 and US-06 met incl. server field errors | 0.75 |
| **M7 Chart and detail (2.5 h)** |  |  |  |  |  |
| T7.1 | `MonitorDetail`: header, `StatsPanel`, actions (check, pause, delete with confirm) | `pages/MonitorDetail.jsx`, `components/StatsPanel.jsx`, `ConfirmDialog.jsx` | T6.4, T5.2, T4.3 | US-07, US-08, US-11 met | 1.25 |
| T7.2 | `LatencyChart`, `buildChartData`, `RangeSelector` | `components/LatencyChart.jsx`, `utils/chart.js` | T7.1 | Section 8.7 satisfied; red markers on failures | 0.75 |
| T7.3 | `RecentChecksTable` with pagination and all states | `components/RecentChecksTable.jsx` | T7.1 | US-10 met | 0.5 |
| **M8 Hardening (2 h)** |  |  |  |  |  |
| T8.1 | Helmet, CORS, general rate limit, trust proxy, startup secret checks, error-handler tests E1-E3 | `app.js`, `config/env.js`, `tests/errors.test.js` | M5 | Section 7.3 table fully implemented | 1 |
| T8.2 | Accessibility and responsive pass | client CSS and components | M7 | Section 8.8 checklist satisfied | 0.5 |
| T8.3 | Run the manual QA checklist (10.5) and fix bugs | various | T8.1, T8.2 | Every box ticked | 0.5 |
| **M9 DevOps (3 h)** |  |  |  |  |  |
| T9.1 | Dockerfiles, `nginx.conf`, `docker-compose.yml`, `.dockerignore` | `server/Dockerfile`, `client/Dockerfile`, compose | M8 | Clean clone: `docker compose up --build` works | 1 |
| T9.2 | CI workflow | `.github/workflows/ci.yml` | T9.1 | Green run on GitHub | 0.5 |
| T9.3 | Deploy the demo: Atlas M0 database, API service, static client; set CORS and API URL variables | platform settings, README demo link | T9.1 | Public URL works end to end; a hosted monitor gets checked about every minute | 1.5 |
| **M10 Docs (2 h)** |  |  |  |  |  |
| T10.1 | README per Section 13.1 | `README.md` | M9 | A stranger can run the app from the README | 1 |
| T10.2 | Screenshots and demo recording | `docs/` | M9 | Checklist 13.3 complete | 0.5 |
| T10.3 | Finalize Code0 log and limitations | `README.md` | all | 3-5 honest entries | 0.5 |
| **Stretch** |  |  |  |  |  |
| TS.1 | Discord notifier per Section 6.7 | `services/notifier.service.js` | M4 | Down and recovery messages arrive; failure never affects checks | 1 |

Total planned: about 26.25 h (plus 1 h stretch). The 72-hour window leaves ample slack for sleep and rework.

### 12.2 Build order and critical path

1. Build **backend first, vertically**: auth -> monitors -> checker -> scheduler -> stats. Verify each with Postman and tests before moving on.
2. Start the frontend (T6.1) as soon as auth endpoints exist if you want to switch contexts; otherwise wait until M5 is done.
3. Chart work (T7.2) needs the results endpoint (T5.2); the form (T6.4) needs monitor CRUD (T3.3).

**Critical path:** T1.1 -> T2.x -> T3.1 and T3.2 -> T3.3 -> T4.1 -> T4.2 -> T5.1 -> T5.2 -> T7.2 -> T8.3 -> T9.1 -> T10.1. Highest-risk items on the path: `ssrfGuard` plus nock tests (T3.2, T4.1). Do them early and time-box each to 1.5x the estimate before simplifying.

### 12.3 Day-by-day schedule

| Day | Plan | Hours |
| --- | --- | --- |
| Day 1 | M1 Setup, M2 Auth, M3 Monitor CRUD, T4.1 checker | 9.5 |
| Day 2 | T4.2-T4.3 scheduler and manual check, M5 Stats, M6 Frontend core, M7 Chart and detail | 9.75 |
| Day 3 | M8 Hardening, M9 DevOps, M10 Docs, stretch if time, final clean-clone test, submit | 7 plus buffer |

Cut order if behind (drop first): stretch alerts, T8.2 polish, frontend CSS polish, CI lint. Never cut: tests for auth, monitors, checker and stats; SSRF guard; README and Code0 log.

## 13. Documentation Deliverables

### 13.1 README outline

1. Title, one-line description, demo link, screenshot
2. Features (matching the MVP list)
3. Tech stack and why each piece was chosen
4. Architecture diagram (from Section 3.1) and folder structure
5. Getting started: Docker path first, then manual path
6. Environment variables (copy of Section 11.5)
7. API overview (endpoint table) and response conventions
8. Testing: how to run, coverage result
9. Security measures, including SSRF and its limits
10. Design decisions and trade-offs (short list from Section 14.2)
11. **Code0 usage log** (Section 13.2)
12. Known limitations (Section 13.4)
13. Dependencies and the reason for each
14. Future improvements

### 13.2 Code0 usage log template

Record an entry right after each real use. Do not fabricate or backfill results.

| Field | Entry |
| --- | --- |
| Task | What I used Code0 for |
| Prompt summary | What I asked (key constraints given) |
| How it helped |  |
| What I verified myself | Tests run, manual checks, edge cases found |
| Outcome | What I kept, changed or rejected, and why |

Example task ideas (pick 3-5 that actually happen):

1. Scaffold the Express app skeleton from the layering rules in Section 3.4
2. Draft the nock-based checker tests from Section 10.3, then review them for missing cases
3. Review `ssrfGuard` for blocked ranges or bypasses I may have missed
4. Explain and draft the point-sampling function for chart results (keep all down checks), then verify with seeded data
5. Debug a failing test or an ESM and Jest configuration problem

Each entry must say what you checked yourself; that is what shows understanding.

### 13.3 Screenshot and demo checklist

- [ ] Login and register pages
- [ ] Dashboard with at least one up, one down and one paused monitor
- [ ] Add-monitor form with a validation error shown
- [ ] Detail page with 24h chart showing red failure markers
- [ ] Detail page on 7d range with stats and recent checks
- [ ] Blocked-address error for `http://localhost`
- [ ] Mobile width view of the dashboard
- [ ] CI run passing and test coverage output
- [ ] 2-3 minute screen recording: register, add a failing and a healthy monitor, watch a check happen, show the chart, delete, show tests passing
- [ ] Seed at least a few hours of data before recording (or lower the interval to 1 minute well in advance)

### 13.4 Known limitations (draft)

- The scheduler runs in-process: one server instance only, and no checks happen while the server is down (missed checks are not backfilled).
- Checks come from a single location; a regional network problem looks like an outage.
- Uptime is based on check counts, not wall-clock time, so accuracy is limited by the interval.
- No flap protection: one failed check (after one retry) flips the status.
- JWTs live in `localStorage`, last 7 days and cannot be revoked server-side.
- No password reset or email verification.
- Any destination port is allowed; response bodies are never read, which limits SSRF impact but does not remove it.
- History is attached to the monitor, not the URL; editing the URL keeps old data.
- Raw checks are retained for 30 days only; no long-term rollups.
- The chart is sampled to about 500 up checks; every failed check is always kept.
- DNS rebinding: the guard re-resolves hostnames at every hop but does not pin the connection to the validated IP, so a hostname that changes its answer between check and connect could bypass it.
- Polling every 30 s, so the UI can lag up to that long.
- A single global Discord webhook (stretch) rather than per-user alerts.
- Free-tier hosting may sleep and pause checks.

## 14. Interview Preparation

### 14.1 Twenty likely questions

| # | Question | Model answer |
| --- | --- | --- |
| 1 | Why one master cron instead of a job per monitor? | One job survives restarts and edits with no re-registration. Each tick queries `nextCheckAt <= now`, so the database is the schedule. |
| 2 | How do you decide a service is up or down? | Final status after redirects: 2xx is up, anything else is down. Timeouts, DNS and connection errors are down. A network error gets one retry. |
| 3 | What is SSRF and how did you stop it? | Users make my server request URLs, so they could target internal addresses. I block private, loopback and metadata ranges, resolve DNS and test every returned address, and re-check every redirect hop. |
| 4 | What is DNS rebinding and does your guard handle it? | A hostname returns a public IP at validation and a private IP at connect time. My guard re-resolves and checks at create, update and every redirect hop, but does not pin the connection, so a small window remains. It is documented; the fix is a custom lookup that connects to the validated IP. |
| 5 | Why JWT in localStorage? | It is simple and not exposed to CSRF. The cost is XSS exposure, mitigated by React escaping and a CSP header set in nginx. The upgrade is an httpOnly SameSite cookie with CSRF protection. |
| 6 | How do you stop users reading others' monitors? | Every query filters on `{ _id, user }` in one helper, `getOwnedMonitor`. Foreign ids return 404, so existence is not leaked. |
| 7 | Why bcrypt and why cost 10? | bcrypt is slow by design and salted. Cost 10 is a common balance; the cost can be raised later and the hash stores it. Passwords are capped at 72 chars, bcrypt's limit. |
| 8 | Why MongoDB for this? | The data is document-shaped and the stack is MERN. Time-series collections are an option for results, but a normal collection with a compound index and TTL is simpler and enough at this scale. |
| 9 | How does the TTL index work? | A background task deletes documents whose `checkedAt` is older than 30 days. It runs about once a minute, so deletion is approximate. It caps storage with no code. |
| 10 | How does one failing check not crash the scheduler? | Each check is wrapped in try/catch and run through `Promise.allSettled`; the tick has an overlap guard and top-level logging. |
| 11 | What happens after a restart? | Overdue monitors have `nextCheckAt` in the past, so they run on the first tick. Missed checks are not backfilled, which is documented. |
| 12 | How is uptime calculated and what is the weakness? | `up / total * 100` over the range. It counts checks, not time, so it is only as precise as the interval; with no data it is `null`, not 100. |
| 13 | How do you chart 30 days of 1-minute checks? | The service loads only the needed fields with a lean query. If there are more than 500 up checks it keeps every k-th one but never drops a down check, so failures always show as red markers. |
| 14 | How do you test HTTP checks without network access? | `nock` intercepts the HTTP layer and `disableNetConnect` blocks real calls. A dev flag skips the SSRF guard there, and the guard has its own tests. |
| 15 | Why routes, controllers, services, models? | Each layer has one job: controllers only translate HTTP, services hold rules and are reusable by the scheduler, models define data. It makes services testable without HTTP. |
| 16 | How would you scale to multiple instances? | Two instances would both check the same monitors. Move scheduling to one worker, or claim monitors atomically with `findOneAndUpdate`, or use a queue such as BullMQ. |
| 17 | Why polling instead of WebSockets? | The minimum interval is 1 minute, so a 30 s poll is fresh enough. It is far simpler and has fewer failure modes. |
| 18 | Why retry only on network errors? | A 500 is a real answer from the service and should count as down. Retrying only connection-level failures filters blips without hiding outages. |
| 19 | Why validate on both client and server? | The server is the authority and must never trust the client; the client check gives instant feedback. Messages are identical so users see one consistent rule set. |
| 20 | How did you use Code0 and what did you verify yourself? | Describe real entries from the log: what it generated, which tests you ran, what you changed or rejected. Be ready to explain any line. |

### 14.2 Trade-offs to defend

- In-process cron versus a queue: simplicity and explainability versus single-instance limits.
- `localStorage` JWT versus httpOnly cookie.
- Check-based uptime versus time-weighted uptime.
- No flap protection (instant status change) versus extra state and delay.
- Aggregating on read versus pre-computed rollups.
- 30-day TTL versus long-term history.
- 404 versus 403 for foreign resources.
- Allowing any port versus a port allowlist.
- Plain CSS versus Tailwind; express-validator versus Zod.
- Polling versus push.
- Single global Discord webhook versus per-user alert settings.
- No DNS pinning (re-check at create, update and every hop) versus a custom lookup agent that connects to the validated IP.
- Point sampling that keeps all failures versus server-side bucketed aggregation.

## 15. AI Continuation Guide

### 15.1 Rules for any AI assistant continuing this project

1. Read this entire document first. It is the single source of truth; if code and doc disagree, ask or update the doc.
2. Do one task from Section 12.1 at a time. Do not start the next task unprompted.
3. Use the exact names for fields, endpoints, files, error messages and error codes defined here. Do not rename or reshape anything.
4. Follow the layering rules in Section 3.4. Controllers never touch Mongoose; services never see `req` or `res`.
5. Wrap every async controller in `asyncHandler`; throw `ApiError` for expected failures.
6. Use only the dependencies listed in Section 11.8. Any new dependency needs a one-line reason, and the user must approve it.
7. Prefer simple, readable code with short comments on non-obvious logic. The author must be able to explain every line; no clever one-liners, no unexplained abstractions.
8. ES modules only; no TypeScript.
9. Write or update the tests listed for the task (IDs in Section 10.3) in the same change.
10. Never invent features, endpoints or packages. Mark anything beyond MVP as stretch and ask first.
11. Never put secrets in code or logs. Never commit `.env`.
12. Do not fabricate Code0 log entries or test results; say what was and was not run.
13. After each task, state: files changed, how to verify, and which tracker boxes to tick.
14. Commit messages use Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`).

### 15.2 Progress tracker

- [x] T1.1 Server scaffold
- [x] T1.2 Client scaffold
- [x] T1.3 Repo hygiene and test harness
- [x] T2.1 User model and validation
- [x] T2.2 Auth service, controller, routes
- [x] T2.3 Auth middleware and `/auth/me`
- [x] T2.4 Auth tests
- [x] T3.1 Monitor model
- [x] T3.2 SSRF guard and tests
- [x] T3.3 Monitor CRUD
- [x] T3.4 Monitor tests
- [x] T4.1 CheckResult model and checker with tests
- [x] T4.2 Scheduler and persistence
- [x] T4.3 Manual check endpoint
- [x] T5.1 Stats service
- [x] T5.2 Results and stats endpoints
- [x] T5.3 Stats tests
- [x] T6.1 Client API layer and auth context
- [x] T6.2 Login and Register pages
- [x] T6.3 Dashboard
- [x] T6.4 Monitor form
- [x] T7.1 Monitor detail page
- [x] T7.2 Latency chart
- [x] T7.3 Recent checks table
- [x] T8.1 Security hardening and error tests
- [x] T8.2 Accessibility and responsive pass
- [ ] T8.3 Manual QA complete
- [x] T9.1 Docker and Compose
- [x] T9.2 GitHub Actions CI
- [ ] T9.3 Deployment (demo link) *(skipped/optional — using Docker Compose + demo video)*
- [x] T10.1 README
- [ ] T10.2 Screenshots and demo
- [ ] T10.3 Code0 log and limitations
- [ ] TS.1 (stretch) Discord notifier

### 15.3 Prompt template for each milestone task

```
You are continuing the PingPulse project. Read DESIGN.md fully first; it is the single source of truth.
Task: <task ID and title from Section 12.1>
Follow these sections: <e.g. 4.3, 5.4, 9.1>
Files to create or edit: <from the task table>
Constraints: layering rules (3.4), ES modules, no new dependencies, simple code I can explain line by line.
Tests required: <test IDs from 10.3>
Definition of done: <from the task table>
Do not: change unrelated files, rename anything, add features.
Output: the code, a short explanation of each file, the commands to verify, and which tracker boxes to tick.
```

## 16. Risks and Open Questions

### 16.1 Risk table

| # | Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- | --- |
| R1 | Jest ESM configuration or `mongodb-memory-server` download problems | Medium | Medium | Do T1.3 first; pin `MONGOMS_VERSION`; cache the binary in CI |
| R2 | SSRF guard bugs (missed range or bypass) | Medium | High | Table-driven tests S1-S4, per-hop checks, DNS re-check on every hop |
| R3 | Running out of time on the frontend | Medium | Medium | Cut order in 12.3; keep CSS plain and minimal |
| R4 | Chart sampling drops failures or returns too many points | Low | Medium | Tests ST7-ST8 check that all down checks are kept; lean query with field projection |
| R5 | Scheduler overlap or drift causes missed checks | Medium | Medium | `isRunning` guard, 5 s tolerance rule, SC1-SC8 |
| R6 | Free-tier host sleeps and pauses checks during review | High | High | Always-on API instance or VPS; screen recording backup |
| R7 | Atlas or CORS misconfiguration at deploy time | Medium | Medium | Do the Atlas and CORS part of T9.3 early on Day 2 (deploy the health endpoint and login page only), then do the final deploy on Day 3; env table in 11.5 |
| R8 | Cannot explain generated code in the interview | Medium | High | Rule 7 in 15.1; review each file after generation; interview prep 14 |
| R9 | Code0 usage not recorded as required | Medium | High | Log immediately after each use; template in 13.2 |
| R10 | Test target sites (demo URLs) change behavior | Low | Low | Use own test endpoints or well-known stable URLs; document in README |

### 16.2 Remaining decisions with recommended answers

| # | Decision | Recommendation |
| --- | --- | --- |
| D1 | Express 4 or 5 (decided, see A8) | Express 4 (stable, `asyncHandler` is explicit and explainable) |
| D2 | `bcrypt` or `bcryptjs` (decided, see A9) | `bcryptjs` (pure JS, no native build issues in Docker or CI); same API |
| D3 | Timeout also retried? (decided, see A10) | Yes (as specified); worst case 22 s per check |
| D4 | Cross-platform test script | Resolved: use `node --experimental-vm-modules node_modules/jest/bin/jest.js`; no `cross-env` |
| D5 | Lint | Skip for MVP; `npm audit` only |
| D6 | Alerts | Discord webhook only, as stretch after M10 is safe |
| D7 | Demo hosting | Render (API) + static site + Atlas M0, with recording as backup |
| D8 | Frontend tests | None for MVP; add one `buildChartData` test only if time remains |
| D9 | Time zone display | Browser local time; stored UTC |
| D10 | Project name | Keep PingPulse unless you prefer another; rename in README and `package.json` only |

---

**END OF DOCUMENT.** All 16 sections are complete. Assumptions and resolved contradictions from the skeleton are in Section 0.
