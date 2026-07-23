# API Documentation

Base URL: `http://localhost:4000/api`

All routes except `/auth/*` require `Authorization: Bearer <token>`, obtained from `/auth/verify-otp`.

Most routes operate on **your own isolated database** (attached automatically via middleware based
on your account's `dbName`) — you'll never see another user's Agents/Tasks/Knowledge Base/Leads.
`Models` and `Admin` are the exception: global, admin-only.

## Auth
| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/auth/request-otp` | `{ email }` | First-ever email becomes admin automatically. Everyone else must already be an invited, active User record or this is rejected. Dev mode prints the code to backend logs. |
| POST | `/auth/verify-otp` | `{ email, otp }` | Returns `{ token, user: {email, role}, needsSetup, suggestedDbName }`. If `needsSetup` is true, call `/auth/complete-setup` before using any per-user route. |
| POST | `/auth/complete-setup` | `{ dbName, integrationKey?, credentials? }` | First-login only. Assigns this user's isolated database name; optionally sets up an email/microsoft365 integration in the same call. |

## Admin (admin only)
| Method | Path | Notes |
|---|---|---|
| GET | `/admin/users` | List all invited users |
| POST | `/admin/users` | `{ email }` — invite a new user |
| PATCH | `/admin/users/:id` | `{ active: boolean }` — deactivate/reactivate (can't deactivate the admin) |

## Agents (per-user)
| Method | Path | Notes |
|---|---|---|
| GET | `/agents` | Optional `?role=` filter |
| GET | `/agents/presets` | Curated OpenRouter model shortlist |
| GET/POST/PUT/DELETE | `/agents/:id` | See `models/Agent.js` for schema — includes `roleConfig` (role-specific settings incl. `canAssignTasks`) and `pipelineNextAgentId`/`pipelineLeadStatus` (auto-chaining) |

## Tasks (per-user)
| Method | Path | Notes |
|---|---|---|
| GET | `/tasks` | Optional `?status=` / `?agentId=` |
| POST | `/tasks` | `{ title, type, agentId, leadId?, input, createdBy?, scheduledFor? }` — creates and immediately runs it |
| POST | `/tasks/:id/resolve` | `{ outcome: "completed"\|"failed", note }` — manually close a `WAITING_RESPONSE` task |
| DELETE | `/tasks/:id` | |
| DELETE | `/tasks?statuses=COMPLETED,FAILED` | Bulk cleanup |

Task states: `CREATED → ASSIGNED → PROCESSING → (WAITING_APPROVAL | COMPLETED | FAILED)`, then
`WAITING_APPROVAL → (APPROVED | REJECTED)`, `APPROVED → EXECUTING → (COMPLETED | FAILED | WAITING_RESPONSE)`.
On COMPLETED, the engine automatically runs planner auto-assignment (if enabled) and pipeline
auto-chaining (if configured) — see README.

## Approvals (per-user)
| Method | Path | Notes |
|---|---|---|
| GET | `/approvals` | Tasks in `WAITING_APPROVAL` |
| POST | `/approvals/:id/decision` | `{ decision: "approve"\|"edit"\|"reject", editedContent?, reviewer? }` |

## Knowledge Base (per-user)
Standard CRUD at `/knowledge`. Categories: `company, product, pricing, service, customer, rule, objection_handling, policy, agent_instruction`.
Concatenated into every agent's context automatically (`taskEngine.buildContext`).

## Leads (per-user)
Standard CRUD at `/leads`, plus `POST /leads/:id/message`. States:
`SUSPECT, PROSPECT, RESEARCHING, EXPLAINING, STORE_CREATED, KYC_SUBMITTED, KYC_APPROVED, PAYMENT_PENDING, PAYMENT_APPROVED, GIG_CREATED, DEAL_ACTIVE, LOST`.

## Models (admin only, global)
| Method | Path | Notes |
|---|---|---|
| GET | `/models/presets` | Preset model list |
| GET/POST/PUT/DELETE | `/models/accounts` | OpenRouter accounts — shared quota pool across all users |

## Integrations (per-user)
| Method | Path | Notes |
|---|---|---|
| GET | `/integrations` | `email` (SMTP) and `microsoft365` (Graph API) |
| PUT | `/integrations/:key` | `{ credentials, enabled }` |
| DELETE | `/integrations/:key` | |
| GET | `/integrations/:key/test` | Confirms fields are filled — sending a real message is the actual test |

## Analytics (per-user, except account usage)
`GET /analytics/summary`, `GET /analytics/agent-performance` — scoped to your own database;
`accountUsage` in the summary reflects the global OpenRouter pool.

## Execution
The only real external action is `send_message` with `channel: "email"` (SMTP) or
`channel: "microsoft365"` (Graph API) — see `backend/src/services/emailSender.js`. Everything else is
internal reasoning: no browser automation, no social posting, no third-party channel integrations.
