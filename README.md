# AI Workforce Management Platform

A self-hosted, human-supervised AI company: planner/worker/QA/sales/marketing agents that read from
a shared knowledge base, chain into each other automatically, and hand real external actions (email
only) to a human approval queue before anything actually sends.

### Author @thinkxis - Dipesh Bhoir

### PLEASE DONATE HERE TO KEEP THIS PROJECT ALIVE
https://paypal.me/hypatiaAgent

### IF YOU ARE A BIG COMPANY INTRESTED IN SUPPORTING OUR WORK
### PLEASE EMAIL US ON DipeshBhoir@hotmail.com



## What changed in this version

This build removed OpenClaw and social-media auto-posting entirely, and added multi-user isolation.
If you're coming from an earlier version of this project: the architecture is meaningfully different
now. Here's the shape of it:

- **No OpenClaw, no social posting.** The only real external action is sending email (SMTP or
  Microsoft 365 Graph API), gated by human approval same as before.
- **Multiple OpenRouter accounts** to spread quota/cost — unchanged, still the main lever for
  reducing your model bill.
- **Agents chain into each other automatically** via pipeline settings (`pipelineNextAgentId`,
  `pipelineLeadStatus` on each Agent) — unchanged from before.
- **Planners can now actually assign work**, not just describe a plan. A planner agent with
  `roleConfig.canAssignTasks` enabled gets a live roster of every other active agent injected into
  its context automatically (name, role, description, task types) and can end its response with a
  structured JSON block that creates real tasks for real agents — see "Planner auto-assignment" below.
- **Every user gets their own isolated database.** Agents, Tasks, Knowledge Base, and Leads are no
  longer a shared collection filtered by owner — each signed-in user's data lives in its own MongoDB
  database (same Mongo server, different database name), so one user's agents/knowledge can never
  leak into another's. Models (OpenRouter accounts) stay global/shared, since pooling quota across
  users is the whole point of having multiple accounts.
- **Invite-only, admin-gated login.** The first person to ever log in becomes admin automatically.
  Everyone after that must be invited by the admin (Admin panel) before they can request an OTP.
  Only the admin can see/manage Models (OpenRouter API keys).
- **Channels tab** (was "Comms") — a chat-style transcript grouped by lead, filterable to one agent's
  messages at a time, instead of a flat task list.

One honest limitation, not a bug: the MongoDB **connection string** (`MONGO_URI`) is still a
deploy-time environment variable, not something a user sets from the UI. That's a hard technical
constraint — the app needs some database connection before it can store anything, including a URL
typed into a setup form. What genuinely is per-user and UI-configurable is each user's own database
**name** within that one Mongo server, assigned during first-login setup — that's what actually
isolates everyone's data, and it's real.

## Read this first

I couldn't build or run this in my sandbox (no network access there), so nothing here has been
through `npm install` / `docker compose up` / a browser yet. Treat first boot as a real first run.

## Architecture

```
Angular Dashboard  →  Backend API (Node/Express)  →  MongoDB (one server)
                                │                          │
                    ┌───────────┴───────────┐      ┌───────┴────────┐
              per-user database A     per-user database B    system database
              (Agents/Tasks/            (Agents/Tasks/         (Users, admin,
               Knowledge/Leads/          Knowledge/Leads/       invite list)
               Integrations)             Integrations)
                                                            ModelAccount (global,
                                                             shared OpenRouter pool)
```

Task engine (state machine) → Human Approval Queue → email send (SMTP / Microsoft 365 Graph).
Pipeline chaining and planner auto-assignment happen inside the task engine, per-user, entirely
before anything reaches the approval queue.

## Project layout

```
backend/     Node/Express API + task engine + model router + scheduler
frontend/    Angular dashboard (12 pages: Dashboard, Agents, Tasks, Leads, Channels,
             Integrations, Approvals, Knowledge Base, Models*, Admin*, Analytics, Setup)
             (* admin-only)
docs/        API reference
docker-compose.yml
.env.example
```

## Setup

1. Copy the env file and fill in secrets:
   ```
   cp .env.example .env
   ```
   Set `JWT_SECRET` to a long random string. `MONGO_URI` defaults to the local `mongo` container —
   point it at Atlas or another cluster if you'd rather, but set it once here, not later.

2. Start everything:
   ```
   docker compose up --build
   ```

3. Open `http://localhost:4200`. Log in with **your own email first** — you'll automatically become
   admin. OTP prints to `docker compose logs -f backend` in dev mode.

4. You'll land on a **first-login setup screen**: confirm/edit your database name, optionally set up
   email sending (SMTP or Microsoft 365) right there or skip and do it later on Integrations.

5. Now on the dashboard:
   - **Admin tab** (you only) → invite teammates by email. They can't log in until you do this.
   - **Models tab** (you only) → add at least one OpenRouter account (name + API key + daily limit).
     Add several to spread quota/cost across keys.
   - **Agents tab** → create your agents. Each teammate you invite gets their own separate set —
     nothing here is shared between users except the OpenRouter pool.
   - **Knowledge Base tab** → your own, private to your account.
   - **Tasks tab** → create a task, watch it run, chain automatically via pipeline settings.
   - **Approvals tab** → review before anything real goes out by email.
   - **Channels tab** → the conversational view of everything that's happened, grouped by lead.

## Planner auto-assignment

Turn on `roleConfig.canAssignTasks` on a planner agent (checkbox on the Agents page), and its system
prompt should end responses with a block like:

```
{
  "assignments": [
    { "agentName": "Lead Suspect", "title": "Source suspects in Andheri West", "input": "Look for hardware stores and plumbers in Andheri West, Mumbai." }
  ]
}
```

The task engine automatically injects a roster of every other active agent (name, role, description,
task types) into this planner's context, so it can pick real agents without you hard-wiring a fixed
next step. When its task completes, each assignment becomes a real task for the named agent — same as
if you'd typed it into the Tasks tab. This does **not** bypass approval: each created task still
respects its own agent's `requiresApprovalForExternalActions` setting.

If the model doesn't produce valid JSON (more likely on weaker free-tier models), nothing breaks —
it's logged in the task's history and nothing gets created.

## Model management

Providers and models are never hard-coded. Each agent stores a `provider` (`openrouter`), a
`modelId` (any OpenRouter model string), and an optional pinned `accountId`. The model router
(`backend/src/services/modelRouter.js`) picks the agent's pinned account if it has quota left today,
otherwise the account with the most remaining daily quota.

## Production notes

- Put a reverse proxy (Caddy, nginx, Traefik) in front of `frontend`/`backend` for TLS.
- Rotate `JWT_SECRET`; never commit `.env`.
- Credentials (OpenRouter keys — admin-only; email/Graph secrets — per-user) are stored in MongoDB
  in plain form, not masked. Restrict DB network access accordingly.
- Replace the OTP dev-mode logger with a real email/SMS provider before exposing this beyond your
  own machine.
- The task engine caps nothing on cost by default beyond OpenRouter's own account limits you set —
  add spend alerts if that matters for your use case.
- Per-user database names are validated (3-60 chars, letters/numbers/underscore) and checked for
  collisions at setup time, but there's no admin UI yet to rename/merge/delete a user's database if
  they leave — that's a manual MongoDB operation for now.
