const mongoose = require("mongoose");

const TASK_STATES = [
  "CREATED",
  "ASSIGNED",
  "PROCESSING",
  "WAITING_APPROVAL",
  "APPROVED",
  "REJECTED",
  "EXECUTING",
  "COMPLETED",
  "FAILED",
  "WAITING_RESPONSE"
];

const TaskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    type: { type: String, required: true }, // e.g. "outreach", "qa_review", "campaign_brief"
    agentId: { type: mongoose.Schema.Types.ObjectId, ref: "Agent", required: true },
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: "Lead", default: null },
    createdBy: { type: String, default: "planner" }, // "planner" | "human" | agent name

    input: { type: mongoose.Schema.Types.Mixed, default: {} },
    output: { type: mongoose.Schema.Types.Mixed, default: null },

    // What was actually sent to the model — the full company-brain context plus
    // the specific instruction — captured for inspection/debugging.
    promptContext: {
      systemPrompt: { type: String, default: "" },
      userPrompt: { type: String, default: "" }
    },

    status: { type: String, enum: TASK_STATES, default: "CREATED" },
    history: [
      {
        status: { type: String, enum: TASK_STATES },
        note: { type: String, default: "" },
        actor: { type: String, default: "system" },
        // When a history entry represents "this spawned another task" (pipeline
        // auto-chain, planner auto-assignment, auto-created-lead follow-up),
        // this points at that task so the UI can link straight to it instead
        // of just describing it in text.
        relatedTaskId: { type: mongoose.Schema.Types.ObjectId, ref: "Task", default: null },
        at: { type: Date, default: Date.now }
      }
    ],

    requiresApproval: { type: Boolean, default: true },
    // If set, an APPROVED task won't execute until this date — used for
    // content generated ahead of its intended send date.
    scheduledFor: { type: Date, default: null },
    approval: {
      status: { type: String, enum: ["pending", "approved", "edited", "rejected"], default: "pending" },
      editedContent: { type: String, default: null },
      reviewer: { type: String, default: null },
      reviewedAt: { type: Date, default: null }
    },

    externalAction: {
      action: { type: String, default: null }, // "send_message" (email/microsoft365)
      parameters: { type: mongoose.Schema.Types.Mixed, default: {} },
      result: { type: mongoose.Schema.Types.Mixed, default: null }
    },

    cost: { type: Number, default: 0 },
    tokensUsed: { type: Number, default: 0 },
    error: { type: String, default: null }
  },
  { timestamps: true }
);

TaskSchema.methods.pushHistory = function (status, note, actor = "system", relatedTaskId = null) {
  this.history.push({ status, note, actor, relatedTaskId, at: new Date() });
  this.status = status;
};

module.exports = { TaskSchema, TASK_STATES };