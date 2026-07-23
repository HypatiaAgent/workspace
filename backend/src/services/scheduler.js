const cron = require("node-cron");
const User = require("../models/User");
const { getUserModels } = require("../config/userModels");
const taskEngine = require("./taskEngine");

/**
 * Runs the given per-user pass function against every active, fully set up
 * user's isolated database. Scheduler jobs are internal/trusted — they
 * aren't tied to a single HTTP request, so they loop across everyone
 * instead of relying on req.db like the routes do.
 */
async function forEachUserDb(fn) {
  const users = await User.find({ active: true, dbName: { $ne: null } });
  for (const user of users) {
    try {
      const models = getUserModels(user.dbName);
      await fn(models, user);
    } catch (err) {
      console.error(`[scheduler] pass failed for ${user.email}:`, err.message);
    }
  }
}

/**
 * Runs hourly. Auto-resolves tasks that have sat in WAITING_RESPONSE for
 * 24h+ with no detected reply, and nudges lead status based on simple
 * heuristics. Replace the heuristics with real inbox/webhook polling as you
 * wire up actual reply-detection for your email channel.
 */
async function runMonitoringPass() {
  await forEachUserDb(async (models, user) => {
    const waiting = await models.Task.find({ status: "WAITING_RESPONSE" });
    for (const task of waiting) {
      const hoursWaiting = (Date.now() - new Date(task.updatedAt).getTime()) / 36e5;
      if (hoursWaiting >= 24) {
        await taskEngine.resolveWaitingResponse(models, task._id, {
          outcome: "completed",
          note: "Auto-resolved after 24h with no detected response"
        });
      }
    }

    const leads = await models.Lead.find({ status: { $in: ["PROSPECT", "RESEARCHING", "EXPLAINING"] } });
    for (const lead of leads) {
      const lastMsg = lead.conversation[lead.conversation.length - 1];
      if (lastMsg && lastMsg.from === "lead" && lead.status === "EXPLAINING") {
        // Placeholder heuristic only — plug in real reply detection here.
      }
    }
    void user;
  });
}

/** Runs hourly — publishes any APPROVED task whose scheduled date has arrived. */
async function publishDuePass() {
  await forEachUserDb(async (models) => {
    const count = await taskEngine.publishScheduledTasks(models);
    if (count) console.log(`[scheduler] published ${count} scheduled task(s)`);
  });
}

function startScheduler() {
  cron.schedule("0 * * * *", () => {
    runMonitoringPass().catch((err) => console.error("[scheduler] error:", err.message));
  });
  console.log("[scheduler] response monitoring scheduled hourly (0 * * * *)");

  cron.schedule("15 * * * *", () => {
    publishDuePass().catch((err) => console.error("[scheduler] error:", err.message));
  });
  console.log("[scheduler] scheduled-send publishing checked hourly");
}

module.exports = { startScheduler, runMonitoringPass, publishDuePass };
