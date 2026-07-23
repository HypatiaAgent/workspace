const express = require("express");
const ModelAccount = require("../models/ModelAccount");
const modelPresets = require("../config/modelPresets");

const router = express.Router();

router.get("/presets", (_req, res) => res.json(modelPresets));

router.get("/accounts", async (_req, res) => {
  const accounts = await ModelAccount.find().sort({ createdAt: -1 });
  res.json(accounts); // apiKey is masked by the schema's toJSON transform
});

router.post("/accounts", async (req, res) => {
  try {
    const account = await ModelAccount.create(req.body);
    res.status(201).json(account);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put("/accounts/:id", async (req, res) => {
  try {
    const account = await ModelAccount.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });
    if (!account) return res.status(404).json({ error: "Account not found" });
    res.json(account);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete("/accounts/:id", async (req, res) => {
  const account = await ModelAccount.findByIdAndDelete(req.params.id);
  if (!account) return res.status(404).json({ error: "Account not found" });
  res.json({ ok: true });
});

module.exports = router;
