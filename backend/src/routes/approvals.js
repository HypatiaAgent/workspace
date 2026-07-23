const express = require("express");
const taskEngine = require("../services/taskEngine");

const router = express.Router();

router.get("/", async (req, res) => {
  const pending = await req.db.Task.find({ status: "WAITING_APPROVAL" })
    .populate("agentId", "name role")
    .sort({ createdAt: 1 });
  res.json(pending);
});

router.post("/:id/decision", async (req, res) => {
  const owned = await req.db.Task.findById(req.params.id);
  if (!owned) return res.status(404).json({ error: "Task not found" });

  const { decision, editedContent, reviewer } = req.body;
  if (!["approve", "edit", "reject"].includes(decision)) {
    return res.status(400).json({ error: "decision must be approve, edit, or reject" });
  }
  try {
    const task = await taskEngine.reviewTask(req.db, req.params.id, {
      decision,
      editedContent,
      reviewer: reviewer || req.user.email
    });
    res.json(task);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
