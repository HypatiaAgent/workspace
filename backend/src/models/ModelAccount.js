const mongoose = require("mongoose");

const ModelAccountSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true }, // e.g. "OpenRouter Account A"
    provider: { type: String, default: "openrouter", enum: ["openrouter"] },
    apiKey: { type: String, required: true }, // stored server-side only, never returned to client
    dailyLimit: { type: Number, default: 200 }, // requests/day, soft cap
    usageToday: { type: Number, default: 0 },
    usageResetAt: { type: Date, default: () => nextMidnightUTC() },
    totalRequests: { type: Number, default: 0 },
    totalTokens: { type: Number, default: 0 },
    totalCostUsd: { type: Number, default: 0 },
    active: { type: Boolean, default: true }
  },
  { timestamps: true }
);

function nextMidnightUTC() {
  const d = new Date();
  d.setUTCHours(24, 0, 0, 0);
  return d;
}

ModelAccountSchema.methods.resetIfNeeded = function () {
  if (new Date() >= this.usageResetAt) {
    this.usageToday = 0;
    this.usageResetAt = nextMidnightUTC();
  }
};

module.exports = mongoose.model("ModelAccount", ModelAccountSchema);
