const express = require("express");
const modelPresets = require("../config/modelPresets");

const router = express.Router();

router.get("/presets", (_req, res) => res.json(modelPresets));

router.get("/", async (req, res) => {
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  const agents = await req.db.Agent.find(filter).sort({ createdAt: -1 });
  res.json(agents);
});

router.get("/:id", async (req, res) => {
  const agent = await req.db.Agent.findById(req.params.id);
  if (!agent) return res.status(404).json({ error: "Agent not found" });
  res.json(agent);
});

router.post("/", async (req, res) => {
  try {
    const agent = await req.db.Agent.create(req.body);
    res.status(201).json(agent);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const agent = await req.db.Agent.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });
    if (!agent) return res.status(404).json({ error: "Agent not found" });
    res.json(agent);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete("/:id", async (req, res) => {
  const agent = await req.db.Agent.findByIdAndDelete(req.params.id);
  if (!agent) return res.status(404).json({ error: "Agent not found" });
  res.json({ ok: true });
});

module.exports = router;
