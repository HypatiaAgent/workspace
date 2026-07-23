const mongoose = require("mongoose");
const { AgentSchema } = require("../models/Agent");
const { TaskSchema } = require("../models/Task");
const { KnowledgeBaseSchema } = require("../models/KnowledgeBase");
const { LeadSchema } = require("../models/Lead");
const { IntegrationSchema } = require("../models/Integration");

// One entry per dbName, so we only ever call conn.model(...) once per name
// per process (calling it twice on the same connection throws
// OverwriteModelError in Mongoose).
const cache = new Map();

/**
 * Returns { Agent, Task, KnowledgeBase, Lead, Integration } bound to the
 * given user's own isolated database — same Mongo server/connection as
 * everything else (mongoose.connection.useDb), just a different database
 * name, which is what actually keeps one user's agents/tasks/knowledge/leads
 * invisible to another user on the same deployment.
 */
function getUserModels(dbName) {
  if (!dbName) throw new Error("getUserModels called without a dbName — user has not completed first-login setup yet.");
  if (cache.has(dbName)) return cache.get(dbName);

  const conn = mongoose.connection.useDb(dbName, { useCache: true });
  const models = {
    Agent: conn.model("Agent", AgentSchema),
    Task: conn.model("Task", TaskSchema),
    KnowledgeBase: conn.model("KnowledgeBase", KnowledgeBaseSchema),
    Lead: conn.model("Lead", LeadSchema),
    Integration: conn.model("Integration", IntegrationSchema)
  };
  cache.set(dbName, models);
  return models;
}

/** Turns an email into a safe, unique-enough default Mongo database name. */
function suggestDbName(email) {
  const slug = String(email)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return `awf_user_${slug}`;
}

module.exports = { getUserModels, suggestDbName };
