const express = require("express");
const ModelAccount = require("../models/ModelAccount");

const router = express.Router();

router.get("/summary", async (req, res) => {
  const [taskCounts, leadCounts, revenueAgg, costAgg, agentCount, accountUsage] = await Promise.all([
    req.db.Task.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    req.db.Lead.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    req.db.Lead.aggregate([{ $group: { _id: null, total: { $sum: "$revenue" } } }]),
    req.db.Task.aggregate([{ $group: { _id: null, total: { $sum: "$cost" } } }]),
    req.db.Agent.countDocuments({ active: true }),
    ModelAccount.find({}, "name usageToday dailyLimit totalCostUsd") // global — shared OpenRouter accounts
  ]);

  res.json({
    tasksByStatus: Object.fromEntries(taskCounts.map((t) => [t._id, t.count])),
    leadsByStatus: Object.fromEntries(leadCounts.map((l) => [l._id, l.count])),
    totalRevenue: revenueAgg[0]?.total || 0,
    totalCost: costAgg[0]?.total || 0,
    activeAgents: agentCount,
    accountUsage
  });
});

router.get("/agent-performance", async (req, res) => {
  const agents = await req.db.Agent.find({}, "name role metrics active").sort({ "metrics.tasksCompleted": -1 });
  res.json(agents);
});

module.exports = router;
