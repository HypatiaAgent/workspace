const mongoose = require("mongoose");

const KnowledgeBaseSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      required: true,
      enum: [
        "company",
        "product",
        "pricing",
        "service",
        "customer",
        "rule",
        "objection_handling",
        "policy",
        "agent_instruction"
      ]
    },
    title: { type: String, required: true },
    content: { type: String, required: true }, // free text / markdown; injected into agent context
    tags: [{ type: String }],
    active: { type: Boolean, default: true }
  },
  { timestamps: true }
);

KnowledgeBaseSchema.index({ category: 1, active: 1 });

module.exports = { KnowledgeBaseSchema };
