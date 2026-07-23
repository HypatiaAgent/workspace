const express = require("express");
const axios = require("axios");
const defs = require("../config/integrationDefs");

const router = express.Router();

// GET /api/integrations — per-user now (email/microsoft365 creds), one entry per known platform.
router.get("/", async (req, res) => {
  const existing = await req.db.Integration.find();
  const byKey = Object.fromEntries(existing.map((i) => [i.key, i]));

  const result = defs.map((def) => {
    const doc = byKey[def.key];
    return {
      key: def.key,
      label: def.label,
      usedFor: def.usedFor,
      implemented: def.implemented,
      fields: def.fields.map(({ name, label, secret, placeholder }) => ({ name, label, secret: !!secret, placeholder })),
      enabled: doc?.enabled ?? true,
      configured: doc ? doc.isConfigured() : false,
      credentials: doc ? doc.credentials : {}
    };
  });
  res.json(result);
});

router.put("/:key", async (req, res) => {
  const def = defs.find((d) => d.key === req.params.key);
  if (!def) return res.status(404).json({ error: "Unknown integration key" });

  let doc = await req.db.Integration.findOne({ key: req.params.key });
  if (!doc) doc = new req.db.Integration({ key: req.params.key, credentials: {} });

  const incoming = req.body.credentials || {};
  for (const field of def.fields) {
    if (field.name in incoming) doc.credentials[field.name] = incoming[field.name];
  }
  if (typeof req.body.enabled === "boolean") doc.enabled = req.body.enabled;

  await doc.save();
  res.json({ key: doc.key, enabled: doc.enabled, configured: doc.isConfigured(), credentials: doc.credentials });
});

router.delete("/:key", async (req, res) => {
  await req.db.Integration.findOneAndDelete({ key: req.params.key });
  res.json({ ok: true });
});

// GET /api/integrations/:key/test — no OpenClaw anymore, so there's no safe
// ping for email/microsoft365 without actually sending something.
router.get("/:key/test", async (req, res) => {
  const doc = await req.db.Integration.findOne({ key: req.params.key });
  if (!doc || !doc.isConfigured()) {
    return res.json({ ok: false, message: "Not configured yet — fill in and save the fields above first." });
  }
  return res.json({ ok: true, message: "Credentials saved. Sending a real message is the actual test." });
});

module.exports = router;
