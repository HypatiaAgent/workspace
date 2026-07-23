const mongoose = require("mongoose");
const defs = require("../config/integrationDefs");

const VALID_KEYS = defs.map((d) => d.key);

const IntegrationSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, enum: VALID_KEYS },
    credentials: { type: mongoose.Schema.Types.Mixed, default: {} },
    enabled: { type: Boolean, default: true }
  },
  { timestamps: true }
);

/** True if every required field for this platform has a non-empty value. */
IntegrationSchema.methods.isConfigured = function () {
  const def = defs.find((d) => d.key === this.key);
  if (!def) return false;
  return def.fields.every((f) => {
    const v = this.credentials?.[f.name];
    return v !== undefined && v !== null && String(v).trim() !== "";
  });
};

module.exports = { IntegrationSchema };
