const express = require("express");

const router = express.Router();

router.get("/", async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.category) filter.category = req.query.category;
  const leads = await req.db.Lead.find(filter).populate("assignedAgentId", "name role").sort({ updatedAt: -1 });
  res.json(leads);
});

router.get("/:id", async (req, res) => {
  const lead = await req.db.Lead.findById(req.params.id).populate("assignedAgentId", "name role");
  if (!lead) return res.status(404).json({ error: "Lead not found" });
  res.json(lead);
});

router.post("/", async (req, res) => {
  try {
    const lead = await req.db.Lead.create(req.body);
    res.status(201).json(lead);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const lead = await req.db.Lead.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!lead) return res.status(404).json({ error: "Lead not found" });
    res.json(lead);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post("/:id/message", async (req, res) => {
  const { from, message } = req.body;
  const lead = await req.db.Lead.findById(req.params.id);
  if (!lead) return res.status(404).json({ error: "Lead not found" });
  lead.conversation.push({ from, message, at: new Date() });
  await lead.save();
  res.json(lead);
});

router.delete("/:id", async (req, res) => {
  const lead = await req.db.Lead.findByIdAndDelete(req.params.id);
  if (!lead) return res.status(404).json({ error: "Lead not found" });
  res.json({ ok: true });
});

module.exports = router;
