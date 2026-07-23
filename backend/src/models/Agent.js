const mongoose = require("mongoose");

// NOTE: this file exports a SCHEMA, not a bound model. Agents live inside
// each user's own isolated database (see config/userModels.js) rather than
// one shared collection — there is no ownerEmail field anymore because the
// database itself is the isolation boundary.
const AgentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    role: {
      type: String,
      required: true,
      enum: ["planner", "worker", "qa", "marketing", "sales", "custom"]
    },
    description: { type: String, default: "" },

    // Model configuration — never hard-coded, editable from the dashboard.
    provider: { type: String, default: "openrouter", enum: ["openrouter"] },
    modelId: { type: String, required: true }, // e.g. "qwen/qwen3-235b-a22b:free"
    temperature: { type: Number, default: 0.7, min: 0, max: 2 },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: "ModelAccount", default: null },

    systemPrompt: { type: String, default: "" },
    permissions: [{ type: String }], // e.g. ["send_message", "create_task", "access_crm"]
    taskTypes: [{ type: String }], // e.g. ["outreach", "qa_review", "campaign_brief"]

    requiresApprovalForExternalActions: { type: Boolean, default: true },
    active: { type: Boolean, default: true },

    // Role-specific settings — shape depends on `role`. Kept schemaless so
    // each role can carry its own relevant fields without a migration:
    //   sales     → { category, vertical }            (matches Lead categories)
    //   qa        → { reviewChecklist }
    //   planner   → { planningFocus, canAssignTasks }
    //   custom    → { notes }
    roleConfig: { type: mongoose.Schema.Types.Mixed, default: {} },

    // Pipeline auto-chaining — cross-role, not tied to a specific role.
    // When this agent's task completes successfully (and is linked to a
    // Lead), the task engine can automatically move the Lead to a new stage
    // and/or kick off the next agent's task. Approval gates on individual
    // tasks still pause the chain until a human approves — see taskEngine.js.
    pipelineNextAgentId: { type: mongoose.Schema.Types.ObjectId, ref: "Agent", default: null },
    pipelineLeadStatus: { type: String, default: null },

    metrics: {
      tasksCompleted: { type: Number, default: 0 },
      tasksFailed: { type: Number, default: 0 },
      tasksApproved: { type: Number, default: 0 },
      tasksRejected: { type: Number, default: 0 },
      totalTokens: { type: Number, default: 0 },
      totalCostUsd: { type: Number, default: 0 },
      avgResponseMs: { type: Number, default: 0 }
    }
  },
  { timestamps: true }
);

module.exports = { AgentSchema };
