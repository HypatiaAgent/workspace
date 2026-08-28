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


## Inspiration
Every small business owner we talked to had the same problem: they'd tried "AI employees" — a chatbot here, a Zapier automation there — but nothing that actually worked like a team. A single AI agent answering support tickets doesn't help if there's no one qualifying the lead first, no one approving the email before it goes out, and no record of who did what. We wanted to build the thing that's actually missing: not one smart chatbot, but a small AI workforce — a planner, a salesperson, a QA reviewer — that can pick up a lead, work it through a real pipeline, and hand off to a human only at the moments that actually matter. We named it after Hypatia, one of history's great teachers and problem-solvers — a fitting namesake for a system built to reason, delegate, and get things done.


## What it does
Hypatia is a multi-tenant AI workforce platform. Each company that signs up gets its own isolated workspace — its own agents, its own leads, its own "company brain" — inside one shared deployment.
Hire an AI team. Spin up agents with a role (planner, sales, QA, marketing, worker, custom), a system prompt, and any OpenRouter model — including free-tier models, so a demo costs nothing to run.
Give them a brain. Upload your pricing, policies, and objection-handling scripts once. Every agent automatically gets that context injected into its prompt, so the whole team stays consistent without repeating instructions.
Let them work leads. Leads move through a real funnel — suspect → prospect → researching → deal active — and agents can be chained together, so a planner's output automatically becomes a salesperson's task, which automatically becomes a QA reviewer's task.
Keep a human in the loop. Nothing external — no real email, no real message — ever sends without approval. Every task that touches the outside world pauses in WAITING_APPROVAL until a person approves, edits, or rejects it.
Actually send things. Real SMTP and Microsoft 365 (Graph API) integrations mean approved outreach isn't a mockup — it lands in an actual inbox.
See what it costs. Every task tracks tokens and dollars spent, rolled up per agent, per workspace, and — for admins — across every workspace on the deployment.


## How we built it
The backend is a Node/Express API on MongoDB, with an Angular 17 dashboard on top. The two design decisions we're most proud of:
Tenant isolation via database, not filtering. Instead of an ownerId field on every document (and the constant risk of forgetting a .filter() somewhere), each user gets their own MongoDB database on first login. A middleware layer resolves the caller's database and binds every model to it before a route handler ever runs — so there's no code path where one workspace's data can leak into another's queries.
A task engine that's an actual state machine. Every task moves through an explicit set of allowed transitions (CREATED → ASSIGNED → PROCESSING → WAITING_APPROVAL → APPROVED → EXECUTING → COMPLETED, etc.), enforced centrally — illegal jumps are rejected before they ever touch the database. That's what makes the approval gate trustworthy: there's no code path that lets a task skip straight to "sent."
Auth is invite-only email OTP (no passwords to manage in a hackathon demo), with the first person to log in automatically becoming admin. Agents call out to OpenRouter through a small model router that tracks spend per model account, and a node-cron scheduler handles anything scheduled for later.


## Challenges we ran into
Designing approval without making it annoying. The first version gated everything behind human review, which defeated the point of automation. We reworked it so approval only triggers when a task's output includes an actual external action — internal steps (drafting, QA, planning) run straight through.
Keeping agents consistent without hardcoding. Early on, pricing and policy details were copy-pasted into every agent's prompt individually, and drifted out of sync fast. The knowledge base fixed this — one source of truth, injected fresh into every task.
Multi-tenant isolation under a deadline. Building "one database per user" instead of a simpler shared-collection-with-a-filter approach cost us time we didn't have much of, but a hackathon is exactly when isolation bugs are easiest to accidentally ship — we didn't want to be one missed .filter() away from leaking another team's leads in the demo.
Making free-tier models behave like production ones. Some of the free OpenRouter models we leaned on for cost reasons are inconsistent about following structured instructions, which took real prompt-engineering iteration on the "company brain" injection to get reliable.


## Accomplishments that we're proud of
A genuinely working end-to-end pipeline: create an agent → give it a lead → watch it plan, draft, get reviewed, get approved, and send a real email — with a full audit trail at every step.
Tenant isolation that's structurally enforced, not just filtered — one of the harder things to get right even outside a hackathon timebox.
A task history model detailed enough to actually debug: every state change is timestamped, attributed to an actor, and linked to whatever task it spawned next.
It runs entirely on free-tier models by default, so anyone can clone it and demo the whole workflow without paying for API calls.


## What we learned
Human-in-the-loop isn't a compromise on "real" automation — it's what makes agentic systems trustworthy enough to actually deploy. The approval gate ended up being the feature people reacted to most.
Isolation and data modeling decisions made in week one (databases per tenant, a strict task state machine) paid for themselves immediately once we started adding features on top — we never had to retrofit safety in.
Free-tier LLMs are good enough to prototype a genuinely multi-agent workflow — the constraint pushed us toward better prompt design instead of just throwing more expensive tokens at the problem.


## What's next for Hypatia AI Workspace
More channels. Slack, WhatsApp, and SMS outreach alongside email and Microsoft 365.
Enforced spend limits. Daily model account limits are tracked today but not yet hard-enforced before a call goes out — closing that loop is next.
Agent marketplace / templates. Pre-built agent + knowledge-base bundles for common verticals, so a new workspace can be productive in minutes instead of starting from a blank agent roster.
Richer analytics. Funnel conversion by lead category, cost-per-closed-deal, and agent-to-agent handoff success rates.
Test coverage and hardening. Moving from hackathon-speed to production-ready — automated tests around the task state machine and the tenant-isolation boundary are the first priority.
