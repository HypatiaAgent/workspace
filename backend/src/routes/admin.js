const express = require("express");
const User = require("../models/User");
const { suggestDbName, getUserModels } = require("../config/userModels");

const router = express.Router();

// GET /api/admin/users
router.get("/users", async (_req, res) => {
  const users = await User.find({}, "email role active dbName lastLoginAt createdAt").sort({ createdAt: 1 });
  res.json(users);
});

// POST /api/admin/users { email, dbName? }
// Database name is assigned here, by the admin, at invite time — not left
// for the employee to pick at their own first login.
router.post("/users", async (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  if (!email) return res.status(400).json({ error: "email is required" });

  const existing = await User.findOne({ email });
  if (existing) return res.status(400).json({ error: "That email is already registered" });

  const dbName = String(req.body.dbName || "").trim() || suggestDbName(email);
  if (!/^[a-zA-Z0-9_]{3,60}$/.test(dbName)) {
    return res.status(400).json({ error: "Database name must be 3-60 characters, letters/numbers/underscore only" });
  }
  const clash = await User.findOne({ dbName });
  if (clash) return res.status(400).json({ error: "That database name is already in use — pick another." });

  const user = await User.create({ email, role: "user", active: true, dbName });
  res.status(201).json(user);
});

// PATCH /api/admin/users/:id { active }
router.patch("/users/:id", async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: "User not found" });
  if (user.role === "admin") return res.status(400).json({ error: "Can't deactivate the admin account" });

  if (typeof req.body.active === "boolean") user.active = req.body.active;
  await user.save();
  res.json(user);
});

// GET /api/admin/usage — per-employee totals across everyone's isolated
// database. Deliberately NOT a per-agent breakdown (that's what each
// employee's own Analytics tab already shows for their own account) — this
// is the admin-level "who is using how much" view.
router.get("/usage", async (_req, res) => {
  const users = await User.find({ dbName: { $ne: null } }, "email role active dbName");
  const results = [];

  for (const user of users) {
    const models = getUserModels(user.dbName);
    const [taskCounts, costAgg, tokensAgg, agentCount, leadCount] = await Promise.all([
      models.Task.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      models.Task.aggregate([{ $group: { _id: null, total: { $sum: "$cost" } } }]),
      models.Task.aggregate([{ $group: { _id: null, total: { $sum: "$tokensUsed" } } }]),
      models.Agent.countDocuments({ active: true }),
      models.Lead.countDocuments({})
    ]);
    const byStatus = Object.fromEntries(taskCounts.map((t) => [t._id, t.count]));
    const totalTasks = taskCounts.reduce((sum, t) => sum + t.count, 0);

    results.push({
      email: user.email,
      role: user.role,
      active: user.active,
      totalTasks,
      completedTasks: byStatus.COMPLETED || 0,
      failedTasks: byStatus.FAILED || 0,
      totalCostUsd: costAgg[0]?.total || 0,
      totalTokens: tokensAgg[0]?.total || 0,
      activeAgents: agentCount,
      totalLeads: leadCount
    });
  }

  res.json(results);
});

module.exports = router;