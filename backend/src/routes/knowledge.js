const express = require("express");

const router = express.Router();

router.get("/", async (req, res) => {
  const filter = { active: true };
  if (req.query.category) filter.category = req.query.category;
  const entries = await req.db.KnowledgeBase.find(filter).sort({ category: 1, title: 1 });
  res.json(entries);
});

router.post("/", async (req, res) => {
  try {
    const entry = await req.db.KnowledgeBase.create(req.body);
    res.status(201).json(entry);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const entry = await req.db.KnowledgeBase.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });
    if (!entry) return res.status(404).json({ error: "Entry not found" });
    res.json(entry);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete("/:id", async (req, res) => {
  const entry = await req.db.KnowledgeBase.findByIdAndUpdate(req.params.id, { active: false }, { new: true });
  if (!entry) return res.status(404).json({ error: "Entry not found" });
  res.json({ ok: true });
});

module.exports = router;
