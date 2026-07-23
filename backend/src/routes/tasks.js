const express = require("express");
const taskEngine = require("../services/taskEngine");

const router = express.Router();

router.get("/", async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.agentId) filter.agentId = req.query.agentId;
  const tasks = await req.db.Task.find(filter).populate("agentId", "name role pipelineNextAgentId").sort({ createdAt: -1 }).limit(500);
  res.json(tasks);
});

router.get("/:id", async (req, res) => {
  const task = await req.db.Task.findById(req.params.id).populate("agentId", "name role pipelineNextAgentId");
  if (!task) return res.status(404).json({ error: "Task not found" });
  res.json(task);
});

// Every task in the same lead's pipeline, in order — lets you see what every
// step actually produced without leaving this one task's view, and jump
// between steps to spot which agent needs fixing.
router.get("/:id/chain", async (req, res) => {
  const task = await req.db.Task.findById(req.params.id);
  if (!task) return res.status(404).json({ error: "Task not found" });
  if (!task.leadId) return res.json([task]);

  const chain = await req.db.Task.find({ leadId: task.leadId })
    .populate("agentId", "name role pipelineNextAgentId")
    .sort({ createdAt: 1 });
  res.json(chain);
});

// Re-run a step with the same agent/lead/input — e.g. after you noticed
// something wrong and fixed the agent's prompt, without retyping the task.
router.post("/:id/retry", async (req, res) => {
  const original = await req.db.Task.findById(req.params.id);
  if (!original) return res.status(404).json({ error: "Task not found" });
  try {
    const task = await taskEngine.createTask(req.db, {
      title: `${original.title} (retry)`,
      type: original.type,
      agentId: original.agentId,
      leadId: original.leadId,
      input: original.input,
      createdBy: "retry"
    });
    const processed = await taskEngine.processTask(req.db, task._id);
    res.status(201).json(processed);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Create a task, then immediately run it through the agent (planner-created or human-created).
router.post("/", async (req, res) => {
  try {
    const task = await taskEngine.createTask(req.db, req.body);
    const processed = await taskEngine.processTask(req.db, task._id);
    res.status(201).json(processed);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Re-run processing on a CREATED/ASSIGNED task (rarely needed manually).
router.post("/:id/process", async (req, res) => {
  const owned = await req.db.Task.findById(req.params.id);
  if (!owned) return res.status(404).json({ error: "Task not found" });
  try {
    const task = await taskEngine.processTask(req.db, req.params.id);
    res.json(task);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post("/:id/resolve", async (req, res) => {
  const owned = await req.db.Task.findById(req.params.id);
  if (!owned) return res.status(404).json({ error: "Task not found" });
  const { outcome, note } = req.body;
  try {
    const task = await taskEngine.resolveWaitingResponse(req.db, req.params.id, { outcome, note });
    if (!task) return res.status(400).json({ error: "Task is not currently awaiting a response" });
    res.json(task);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete("/:id", async (req, res) => {
  const task = await req.db.Task.findByIdAndDelete(req.params.id);
  if (!task) return res.status(404).json({ error: "Task not found" });
  res.json({ ok: true });
});

// Bulk cleanup, e.g. DELETE /api/tasks?statuses=COMPLETED,FAILED,REJECTED
router.delete("/", async (req, res) => {
  const statuses = req.query.statuses ? String(req.query.statuses).split(",") : null;
  const filter = statuses ? { status: { $in: statuses } } : {};
  const result = await req.db.Task.deleteMany(filter);
  res.json({ ok: true, deleted: result.deletedCount });
});

module.exports = router;