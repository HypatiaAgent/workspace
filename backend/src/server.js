require("dotenv").config();
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");

const { connectDB } = require("./config/db");
const { startScheduler } = require("./services/scheduler");

const authRoutes = require("./routes/auth");
const adminRoutes = require("./routes/admin");
const agentRoutes = require("./routes/agents");
const taskRoutes = require("./routes/tasks");
const approvalRoutes = require("./routes/approvals");
const knowledgeRoutes = require("./routes/knowledge");
const modelRoutes = require("./routes/models");
const leadRoutes = require("./routes/leads");
const analyticsRoutes = require("./routes/analytics");
const integrationRoutes = require("./routes/integrations");
const { requireAuth, attachUserDb, requireAdmin } = require("./middleware/auth");

const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN || "*" }));
app.use(express.json({ limit: "2mb" }));
app.use(morgan("tiny"));

app.get("/health", (_req, res) => res.json({ ok: true, service: "ai-workforce-backend" }));

// Auth is open (OTP request/verify); complete-setup requires a valid token but not yet a dbName.
app.use("/api/auth", authRoutes);

// Admin-only: user invites, and Models (OpenRouter accounts are global
// shared infrastructure, and raw API keys should only be visible to the
// person managing spend, not every invited user).
app.use("/api/admin", requireAuth, requireAdmin, adminRoutes);
app.use("/api/models", requireAuth, requireAdmin, modelRoutes);

// Everything else is per-user, scoped to that user's own isolated database.
app.use("/api/agents", requireAuth, attachUserDb, agentRoutes);
app.use("/api/tasks", requireAuth, attachUserDb, taskRoutes);
app.use("/api/approvals", requireAuth, attachUserDb, approvalRoutes);
app.use("/api/knowledge", requireAuth, attachUserDb, knowledgeRoutes);
app.use("/api/leads", requireAuth, attachUserDb, leadRoutes);
app.use("/api/analytics", requireAuth, attachUserDb, analyticsRoutes);
app.use("/api/integrations", requireAuth, attachUserDb, integrationRoutes);

app.use((err, _req, res, _next) => {
  console.error("[unhandled]", err);
  res.status(500).json({ error: "Internal server error" });
});

const PORT = process.env.PORT || 4000;

connectDB()
  .then(() => {
    app.listen(PORT, () => console.log(`[server] backend listening on :${PORT}`));
    startScheduler();
  })
  .catch((err) => {
    console.error("[server] failed to start:", err.message);
    process.exit(1);
  });
