# AI Workforce

A multi-tenant platform for running a team of AI agents as a company's virtual workforce — planning, executing, and QA-ing tasks across a sales/lead pipeline, with human-in-the-loop approval before anything goes external.

Built for 30845-all-things-agentic-hackathon 🏆

> **Status:** this is a hackathon build. Expect rough edges — see [Known Limitations](#known-limitations) below.

---

## What it does

Each signed-up company gets its own **isolated workspace** (own database, own agents, own data) inside one shared deployment. Within a workspace, you:

- **Create agents** with a role (`planner`, `worker`, `qa`, `marketing`, `sales`, `custom`), a system prompt, and a model (any OpenRouter model — free-tier presets included).
- **Feed them a "company brain"** — a knowledge base of pricing, policies, objection-handling scripts, etc. — that gets injected into every agent's context automatically.
- **Let agents work a lead pipeline.** Leads move through a funnel (`SUSPECT → PROSPECT → ... → DEAL_ACTIVE`), and agents can be chained (`pipelineNextAgentId`) so completing one agent's task automatically hands off to the next.
- **Gate external actions behind human approval.** Any task that would send a real email/message pauses in `WAITING_APPROVAL` until a human approves, edits, or rejects it.
- **Send for real** via SMTP or Microsoft 365 (Graph API) — configured per workspace under Integrations.
- **Track spend and performance** — per-agent metrics, task costs/tokens, and (for admins) usage across every workspace on the deployment.

Auth is invite-only + OTP (no passwords): the first person to ever log in becomes the admin; everyone else must be added from the Admin panel first.

## Architecture

```
┌─────────────────────┐        ┌──────────────────────────┐
│   Angular frontend   │  REST  │      Express backend      │
│  (dashboard SPA)     │◄──────►│                            │
└─────────────────────┘        │  Auth (OTP + JWT)          │
                                │  Task engine (state machine)│
                                │  Model router (OpenRouter) │
                                │  Scheduler (node-cron)     │
                                └───────────┬────────────────┘
                                            │
                                   ┌────────▼────────┐
                                   │     MongoDB      │
                                   │ ┌───────────────┐│
                                   │ │ system db      ││  Users (email, role, dbName)
                                   │ ├───────────────┤│
                                   │ │ workspace db 1 ││  Agents, Tasks, Leads,
                                   │ │ workspace db 2 ││  KnowledgeBase, Integrations
                                   │ │ workspace db N ││  (one Mongo *database* per user)
                                   │ └───────────────┘│
                                   └───────────────────┘
```

- **Tenant isolation** is done at the database level: one shared MongoDB connection, but each user gets their own database name (assigned at first login), so one workspace's agents/tasks/leads are never queryable from another's.
- **Task engine** is a strict state machine (`CREATED → ASSIGNED → PROCESSING → ... → COMPLETED/FAILED`) — illegal transitions are rejected outright. See [API.md](./API.md#task-lifecycle) for the full diagram.
- **Model router** calls OpenRouter using whichever `ModelAccount` an agent is assigned (or the first available one), tracking token usage and cost back onto both the account and the task.

## Tech stack

| Layer | Stack |
|---|---|
| Frontend | Angular 17 (standalone components), served via Nginx in prod |
| Backend | Node.js, Express, Mongoose |
| Database | MongoDB (single server, multiple per-user databases) |
| Auth | Email OTP + JWT (12h expiry) |
| AI | OpenRouter (any model id, free-tier presets included) |
| Outbound messaging | Nodemailer (SMTP) or Microsoft Graph API |
| Scheduling | node-cron |
| Deployment | Docker Compose (backend + frontend containers) |

## Project structure

```
hy/
├── backend/
│   ├── src/
│   │   ├── config/         # DB connection, integration defs, model presets, per-user model cache
│   │   ├── middleware/      # JWT auth, admin gate, per-user DB attachment
│   │   ├── models/          # Mongoose schemas (Agent, Task, Lead, KnowledgeBase, Integration, User)
│   │   ├── routes/          # Express routers, one per resource
│   │   ├── services/        # taskEngine (state machine), modelRouter, emailSender, scheduler
│   │   └── server.js         # App entry point
│   └── Dockerfile
├── frontend/
│   └── src/app/
│       ├── pages/            # One page per sidebar section (dashboard, agents, tasks, leads, ...)
│       └── services/          # API client, auth service, guards, interceptor
├── docker-compose.yml
├── .env.example
└── API.md
```

## Getting started

### Prerequisites

- Node.js 18+
- MongoDB (local, Docker, or Atlas)
- An [OpenRouter](https://openrouter.ai) API key (free-tier models work fine for a demo)

### 1. Clone and configure

```bash
git clone <this-repo>
cd hy
cp .env.example .env
```

Fill in `.env`:

```bash
JWT_SECRET=<a long random string>
MONGO_URI=mongodb://localhost:27017/ai_workforce_system
CORS_ORIGIN=http://localhost:4200
OTP_DEV_MODE=true          # OTP codes print to the backend console instead of being emailed
API_URL=http://localhost:4000/api
```

### 2. Run the backend

```bash
cd backend
npm install
npm run dev        # nodemon, or `npm start` for a plain run
```

The API is now on `http://localhost:4000`. Health check: `GET /health`.

### 3. Run the frontend

```bash
cd frontend
npm install
npm start           # ng serve, http://localhost:4200
```

### 4. Log in

1. Go to `http://localhost:4200/login` and enter any email — the **first email to log in becomes the admin**.
2. With `OTP_DEV_MODE=true`, the OTP is printed to the backend console (not emailed) — check your terminal.
3. Complete first-login setup (this assigns your isolated workspace database).
4. From the Admin panel, invite additional teammates by email — everyone after the first admin must be invited before they can request an OTP.

### Docker Compose (alternative)

```bash
docker compose up --build
```

Builds and runs both containers; frontend on `:4200`, backend on `:4000`. Set `MONGO_URI`, `JWT_SECRET`, etc. as environment variables or in a `.env` file alongside `docker-compose.yml`.

## Using it

1. **Knowledge** — add your company's pricing, policies, and scripts. This gets pulled into every agent's system prompt automatically.
2. **Models** *(admin only)* — add an OpenRouter API key as a `ModelAccount` (or use one of the free presets).
3. **Agents** — create an agent, pick a role and model, write a system prompt, optionally chain it to a next agent via `pipelineNextAgentId`.
4. **Leads** — add a lead (or let a `planner` agent create tasks against one).
5. **Tasks** — created automatically by agent chaining/planning, or manually via the Tasks page. Anything that would message a real person lands in **Approvals** first.
6. **Integrations** — connect SMTP or Microsoft 365 credentials so approved outreach can actually send.
7. **Analytics** — track task outcomes, cost, tokens, and per-agent performance.

## API

Full endpoint reference, request/response shapes, and the task state machine are documented in **[API.md](./API.md)**.

## Known limitations

Built under hackathon time constraints — a few things a production version would need:

- No automated test suite yet.
- Only two outbound channels are implemented (SMTP, Microsoft 365) — no Slack/WhatsApp/SMS yet.
- No rate limiting on the OTP or API endpoints.
- Model spend limits (`dailyLimit` on a `ModelAccount`) are tracked but not yet hard-enforced before a call goes out.
- Secrets in `.env.example` / `docker-compose.yml` are placeholders for local dev only — rotate `JWT_SECRET` and any Mongo credentials before deploying anywhere real.

## License

TBD — add your hackathon's license or a placeholder here before publishing.
