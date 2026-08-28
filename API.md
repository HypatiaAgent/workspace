# API Reference

Base URL: `http://localhost:4000/api` (or `API_URL` from your `.env`)

All request/response bodies are JSON. All routes except `/auth/*` and `/health` require a bearer token.

```
Authorization: Bearer <jwt>
```

## Contents

- [Auth model](#auth-model)
- [Health](#health)
- [Auth](#auth)
- [Admin](#admin-admin-only)
- [Models](#models-admin-only)
- [Agents](#agents)
- [Tasks](#tasks)
- [Task lifecycle](#task-lifecycle)
- [Approvals](#approvals)
- [Leads](#leads)
- [Knowledge base](#knowledge-base)
- [Integrations](#integrations)
- [Analytics](#analytics)
- [Error format](#error-format)

---

## Auth model

Three middleware layers, applied per route group:

| Middleware | Does |
|---|---|
| `requireAuth` | Verifies the JWT bearer token, attaches `req.user` (`{ sub, email, role }`) |
| `attachUserDb` | Loads the user record, blocks if inactive or if first-login setup isn't finished (`409 SETUP_REQUIRED`), attaches `req.db` — the Mongoose models scoped to that user's own workspace database |
| `requireAdmin` | Blocks unless `req.user.role === "admin"` |

Route groups:

| Path prefix | Middleware |
|---|---|
| `/api/auth` | none (public) |
| `/api/admin`, `/api/models` | `requireAuth`, `requireAdmin` |
| everything else | `requireAuth`, `attachUserDb` |

There is no password — login is email + one-time code, and access is invite-only after the first account.

---

## Health

### `GET /health`

No auth required.

```json
{ "ok": true, "service": "ai-workforce-backend" }
```

---

## Auth

### `POST /api/auth/request-otp`

Request a one-time code. The **first ever** account to call this becomes admin automatically; every subsequent new email is rejected unless an admin has already added it via the Admin panel.

**Body**
```json
{ "email": "you@company.com" }
```

**Response**
```json
{ "ok": true, "message": "OTP printed to backend logs (dev mode)" }
```

With `OTP_DEV_MODE=true`, the code is logged server-side rather than emailed — check the backend console.

**Errors:** `400` missing email · `403` email not invited · `403` account deactivated

---

### `POST /api/auth/verify-otp`

**Body**
```json
{ "email": "you@company.com", "otp": "123456" }
```

**Response**
```json
{
  "token": "<jwt, 12h expiry>",
  "user": { "email": "you@company.com", "role": "admin" },
  "needsSetup": true,
  "suggestedDbName": "awf_user_you_company_com"
}
```

If `needsSetup` is `true`, the frontend should route to `/setup` before hitting any other endpoint (they'll all 409 otherwise).

**Errors:** `400` no OTP requested / OTP expired / incorrect OTP

---

### `POST /api/auth/complete-setup`

First-login only. Assigns the caller's isolated workspace database name and, optionally, sets up an initial integration in one step. Requires `requireAuth` (a valid token), but not yet a workspace.

**Body**
```json
{
  "dbName": "acme_co",
  "integrationKey": "email",
  "credentials": { "host": "smtp.acme.com", "port": "587", "user": "...", "pass": "...", "from": "..." }
}
```
All fields optional except that `dbName`, if provided, must match `^[a-zA-Z0-9_]{3,60}$`. Omit it to accept the suggested name. `integrationKey`/`credentials` are optional — skip both to just claim a workspace.

**Response**
```json
{ "ok": true, "dbName": "acme_co" }
```

**Errors:** `400` setup already completed / invalid dbName / dbName taken

---

## Admin (admin only)

### `GET /api/admin/users`

List every user across the deployment.

```json
[
  { "_id": "...", "email": "you@company.com", "role": "admin", "active": true, "dbName": "awf_user_you", "lastLoginAt": "...", "createdAt": "..." }
]
```

### `POST /api/admin/users`

Invite a new user. This is the only way anyone but the first admin gets in.

**Body**
```json
{ "email": "teammate@company.com", "dbName": "optional_custom_name" }
```
`dbName` defaults to a slug of the email if omitted. Must be unique and match `^[a-zA-Z0-9_]{3,60}$`.

**Response:** `201` with the created user. **Errors:** `400` email already registered / invalid or taken dbName

### `PATCH /api/admin/users/:id`

Activate/deactivate a user (deactivated users can't request an OTP). Cannot deactivate the admin account.

**Body**
```json
{ "active": false }
```

### `GET /api/admin/usage`

Cross-workspace usage rollup — one row per user, aggregated from that user's own isolated database.

```json
[
  {
    "email": "teammate@company.com",
    "role": "user",
    "active": true,
    "totalTasks": 42,
    "completedTasks": 30,
    "failedTasks": 2,
    "totalCostUsd": 1.87,
    "totalTokens": 152340,
    "activeAgents": 4,
    "totalLeads": 19
  }
]
```

---

## Models (admin only)

Model accounts are **global, shared infrastructure** (OpenRouter API keys) — visible only to admins, referenced by agents in any workspace via `accountId`.

### `GET /api/models/presets`

Curated list of free/known-good model IDs for the picker UI.

```json
[{ "label": "Qwen (latest, free)", "modelId": "qwen/qwen3-235b-a22b:free" }, ...]
```

### `GET /api/models/accounts`

List all `ModelAccount`s. `apiKey` is masked in the response.

### `POST /api/models/accounts`

**Body**
```json
{ "name": "OpenRouter Account A", "apiKey": "sk-or-...", "dailyLimit": 200 }
```

### `PUT /api/models/accounts/:id`

Partial update — same shape as create.

### `DELETE /api/models/accounts/:id`

---

## Agents

Agents live inside the caller's own workspace database.

### `GET /api/agents/presets`

Alias of `/api/models/presets`, scoped under agents for the Agent-creation UI.

### `GET /api/agents`

Optional query: `?role=planner|worker|qa|marketing|sales|custom`

### `GET /api/agents/:id`

### `POST /api/agents`

**Body**
```json
{
  "name": "Sales Outreach Agent",
  "role": "sales",
  "description": "Handles first-touch outreach to new leads",
  "modelId": "openai/gpt-oss-120b",
  "accountId": null,
  "temperature": 0.7,
  "systemPrompt": "You write concise, friendly first-touch emails...",
  "permissions": ["send_message", "create_task"],
  "taskTypes": ["outreach"],
  "requiresApprovalForExternalActions": true,
  "roleConfig": { "category": "brand_partner", "vertical": "retail" },
  "pipelineNextAgentId": null,
  "pipelineLeadStatus": null
}
```

`role` ∈ `planner | worker | qa | marketing | sales | custom`. `roleConfig` is schemaless and depends on `role` (see comments in `models/Agent.js`): sales agents typically carry `{ category, vertical }`; QA agents carry `{ reviewChecklist }`; planners carry `{ planningFocus, canAssignTasks }`.

### `PUT /api/agents/:id`

Same body shape, partial updates accepted.

### `DELETE /api/agents/:id`

---

## Tasks

The unit of work an agent processes. See [Task lifecycle](#task-lifecycle) for the state machine.

### `GET /api/tasks`

Optional query: `?status=...&agentId=...`. Returns up to 500, newest first, with `agentId` populated (`name`, `role`, `pipelineNextAgentId`).

### `GET /api/tasks/:id`

### `GET /api/tasks/:id/chain`

Every task belonging to the same `leadId`, oldest first — lets you see a lead's whole pipeline history from any one task in it. Returns `[task]` if the task has no `leadId`.

### `POST /api/tasks`

Creates a task **and immediately runs it** through its agent (system prompt + company knowledge base + task input → model call → status transitions as far as it can go without a human).

**Body**
```json
{
  "title": "First outreach to Acme Co",
  "type": "outreach",
  "agentId": "<agent id>",
  "leadId": "<lead id, optional>",
  "input": { "brief": "Introduce our platform, mention their recent funding round" },
  "createdBy": "human"
}
```

**Response:** `201` with the processed task (may already be `WAITING_APPROVAL`, `COMPLETED`, or `FAILED` depending on what the agent produced).

### `POST /api/tasks/:id/retry`

Re-runs a **new** task with the same agent/lead/input as an existing one — useful after fixing an agent's prompt, without retyping the original input. Title gets a `(retry)` suffix.

### `POST /api/tasks/:id/process`

Re-runs processing on a task still in `CREATED`/`ASSIGNED` (rarely needed manually — `POST /api/tasks` already processes on creation).

### `POST /api/tasks/:id/resolve`

Resolves a task sitting in `WAITING_RESPONSE` (e.g. waiting on a reply from the lead before continuing).

**Body**
```json
{ "outcome": "positive", "note": "Lead replied asking for pricing" }
```

Returns `400` if the task isn't currently in `WAITING_RESPONSE`.

### `DELETE /api/tasks/:id`

### `DELETE /api/tasks`

Bulk delete. Optional query: `?statuses=COMPLETED,FAILED,REJECTED` (omit to delete everything — use carefully).

```json
{ "ok": true, "deleted": 12 }
```

---

## Task lifecycle

Tasks move through a strict state machine; illegal transitions are rejected by the task engine before they ever hit the database.

```
CREATED ──► ASSIGNED ──► PROCESSING ──┬──► WAITING_APPROVAL ──► APPROVED ──► EXECUTING ──┬──► COMPLETED
                                        │                          │                        ├──► FAILED
                                        │                          └──► REJECTED            └──► WAITING_RESPONSE ──┬──► COMPLETED
                                        ├──► EXECUTING (no approval required)                                       └──► FAILED
                                        ├──► COMPLETED
                                        └──► FAILED
```

- A task only needs approval if `requiresApproval` is `true` **and** the agent's output includes an external action (e.g. sending a real email).
- `WAITING_APPROVAL` tasks are resolved via `POST /api/approvals/:id/decision`.
- `WAITING_RESPONSE` tasks (waiting on the lead to reply before the pipeline continues) are resolved via `POST /api/tasks/:id/resolve`.
- Every transition is appended to `history[]` with an actor and timestamp, and — if it spawned a follow-up task via pipeline chaining — a `relatedTaskId` link.
- `scheduledFor`, if set, delays execution of an already-`APPROVED` task until that date (checked by the scheduler).

---

## Approvals

Human-in-the-loop gate for anything a task wants to do externally.

### `GET /api/approvals`

All tasks currently `WAITING_APPROVAL`, oldest first, with `agentId` populated.

### `POST /api/approvals/:id/decision`

**Body**
```json
{ "decision": "approve", "editedContent": null, "reviewer": "optional, defaults to your email" }
```

`decision` ∈ `approve | edit | reject`. Use `edit` with `editedContent` set to change the content before it goes out. Approving/editing moves the task to `EXECUTING`; rejecting moves it to `REJECTED` (terminal).

---

## Leads

The sales pipeline. Funnel stages (`status`) are business-specific, not a generic CRM funnel:

```
SUSPECT → PROSPECT → RESEARCHING → EXPLAINING → STORE_CREATED → KYC_SUBMITTED →
KYC_APPROVED → PAYMENT_PENDING → PAYMENT_APPROVED → GIG_CREATED → DEAL_ACTIVE
                                                                        (or LOST, from any stage)
```

`category` ∈ `freelancer_onsite | freelancer_remote | booking | brand_partner | sourcing_manufacturer | distributor_retailer`

### `GET /api/leads`

Optional query: `?status=...&category=...`. Populates `assignedAgentId` (`name`, `role`), newest-updated first.

### `GET /api/leads/:id`

### `POST /api/leads`

**Body**
```json
{
  "company": "Acme Co",
  "category": "brand_partner",
  "vertical": "retail",
  "contact": { "name": "Jane Doe", "email": "jane@acme.com", "phone": "" },
  "referrer": { "name": "", "type": "none" },
  "onboarding": { "plan": "promo_14usd" }
}
```

### `PUT /api/leads/:id`

Partial update — same shape as create, plus e.g. `status`, `revenue`, `notes`, `assignedAgentId`.

### `POST /api/leads/:id/message`

Append a message to the lead's conversation log (used by agents and humans alike).

**Body**
```json
{ "from": "agent", "message": "Sent initial outreach email" }
```
`from` ∈ `agent | lead | human`.

### `DELETE /api/leads/:id`

---

## Knowledge base

The "company brain" — injected into every agent's system prompt at task time, grouped by category.

`category` ∈ `company | product | pricing | service | customer | rule | objection_handling | policy | agent_instruction`

### `GET /api/knowledge`

Optional query: `?category=...`. Returns only `active: true` entries, sorted by category then title.

### `POST /api/knowledge`

**Body**
```json
{ "category": "pricing", "title": "Standard plan pricing", "content": "...", "tags": ["pricing", "standard"] }
```

### `PUT /api/knowledge/:id`

### `DELETE /api/knowledge/:id`

Soft delete — sets `active: false` rather than removing the document.

---

## Integrations

Per-workspace credentials for sending real outbound messages. Defined statically in `config/integrationDefs.js`; currently:

| Key | Label | Used for |
|---|---|---|
| `email` | Email (SMTP) | `send_message` over plain SMTP, via Nodemailer |
| `microsoft365` | Microsoft 365 / Azure AD | `send_message` via Microsoft Graph `/sendMail`, client-credentials OAuth |

### `GET /api/integrations`

Returns every known integration definition merged with the workspace's saved credentials (secret fields are still returned here — this endpoint is meant for the settings form, not a public listing).

```json
[
  {
    "key": "email",
    "label": "Email (SMTP)",
    "usedFor": "send_message (channel: email)",
    "implemented": true,
    "fields": [{ "name": "host", "label": "SMTP host", "secret": false }, ...],
    "enabled": true,
    "configured": false,
    "credentials": {}
  }
]
```

### `PUT /api/integrations/:key`

Upserts credentials for one integration. Only fields present in the body are updated — you can save partial progress.

**Body**
```json
{ "credentials": { "host": "smtp.acme.com", "port": "587", "user": "sales@acme.com", "pass": "...", "from": "sales@acme.com" }, "enabled": true }
```

### `DELETE /api/integrations/:key`

Removes saved credentials for that integration.

### `GET /api/integrations/:key/test`

Checks whether the integration is configured. There is no safe no-op ping for either provider — this only confirms `configured: true`; actually sending a message is the real test.

```json
{ "ok": true, "message": "Credentials saved. Sending a real message is the actual test." }
```

---

## Analytics

Workspace-scoped dashboards.

### `GET /api/analytics/summary`

```json
{
  "tasksByStatus": { "COMPLETED": 30, "FAILED": 2, "WAITING_APPROVAL": 3 },
  "leadsByStatus": { "SUSPECT": 5, "DEAL_ACTIVE": 2 },
  "totalRevenue": 4200,
  "totalCost": 1.87,
  "activeAgents": 4,
  "accountUsage": [{ "name": "OpenRouter Account A", "usageToday": 12, "dailyLimit": 200, "totalCostUsd": 1.87 }]
}
```

`accountUsage` reflects the global shared `ModelAccount`s, not just this workspace's share of them.

### `GET /api/analytics/agent-performance`

All agents in the workspace, sorted by `metrics.tasksCompleted` descending.

```json
[{ "name": "Sales Outreach Agent", "role": "sales", "active": true, "metrics": { "tasksCompleted": 12, "tasksFailed": 1, "totalCostUsd": 0.42, "avgResponseMs": 2100 } }]
```

---

## Error format

Every error response is a JSON object with a single `error` field:

```json
{ "error": "Human-readable message" }
```

Common status codes: `400` validation/bad input · `401` missing/invalid token · `403` forbidden (deactivated, not admin, not invited) · `404` not found · `409` setup required · `500` unhandled server error.
