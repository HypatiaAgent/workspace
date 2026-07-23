const emailSender = require("./emailSender");
const modelRouter = require("./modelRouter");

// Allowed transitions — the engine refuses to jump states out of order.
const TRANSITIONS = {
  CREATED: ["ASSIGNED"],
  ASSIGNED: ["PROCESSING"],
  PROCESSING: ["WAITING_APPROVAL", "EXECUTING", "COMPLETED", "FAILED"],
  WAITING_APPROVAL: ["APPROVED", "REJECTED"],
  APPROVED: ["EXECUTING"],
  REJECTED: [],
  EXECUTING: ["COMPLETED", "FAILED", "WAITING_RESPONSE"],
  WAITING_RESPONSE: ["COMPLETED", "FAILED"],
  COMPLETED: [],
  FAILED: []
};

function assertTransition(from, to) {
  if (!TRANSITIONS[from]?.includes(to)) {
    throw new Error(`Illegal task transition: ${from} -> ${to}`);
  }
}

/**
 * When a task auto-chains or gets auto-assigned into a lead-linked task, the
 * new task's input has no way to know who to actually email — a human
 * typing it manually would fill in parameters.to, but nothing does that for
 * an automatically-created task. This fills it in from the Lead's own
 * contact.email when available, so an outreach agent further down the chain
 * can actually send without a human editing task.input by hand first.
 * Harmless to attach even if the next agent doesn't need it — these fields
 * are only read when that agent's task ends up requiring approval for an
 * external action; otherwise they're just ignored.
 */
async function withDefaultSendParams(models, leadId, input) {
  if (!leadId) return input;
  try {
    const lead = await models.Lead.findById(leadId);
    if (lead?.contact?.email) {
      return {
        ...input,
        action: input.action || "send_message",
        parameters: { channel: "email", to: lead.contact.email, ...(input.parameters || {}) }
      };
    }
  } catch {
    // fall through and just use the input as given
  }
  return input;
}

/**
 * Builds the system prompt for an agent: company knowledge base, its own
 * instructions, and — for planners allowed to assign work — a live roster
 * of every other active agent it could hand work to, so it can decide who
 * to use without a human hard-wiring a fixed "next agent."
 */
async function buildContext(models, agent) {
  const entries = await models.KnowledgeBase.find({ active: true }).sort({ category: 1 }).lean();
  const grouped = entries.reduce((acc, e) => {
    acc[e.category] = acc[e.category] || [];
    acc[e.category].push(`${e.title}:\n${e.content}`);
    return acc;
  }, {});

  const brainText = Object.entries(grouped)
    .map(([cat, items]) => `## ${cat}\n${items.join("\n\n")}`)
    .join("\n\n");

  const parts = [
    `You are ${agent.name}, working as ${agent.role} for this company.`,
    agent.systemPrompt ? `Role instructions:\n${agent.systemPrompt}` : "",
    `--- Company Brain (source of truth) ---\n${brainText || "(no knowledge base entries yet)"}`,
    "Follow company pricing, discount, and approval rules exactly. If an action would go external (sending an email), produce the content but do not assume it is approved."
  ];

  if (agent.roleConfig?.canAssignTasks) {
    const siblings = await models.Agent.find({ _id: { $ne: agent._id }, active: true }, "name role description taskTypes").lean();
    const roster = siblings
      .map((a) => `- ${a.name} (${a.role}): ${a.description || "no description"} [handles: ${(a.taskTypes || []).join(", ") || "unspecified"}]`)
      .join("\n");
    parts.push(
      `--- Agents available to assign work to ---\n${roster || "(no other active agents exist yet)"}\n` +
        `Use the exact agent name when assigning. Only assign to agents in this list — do not invent agent names.`
    );
  }

  return parts.filter(Boolean).join("\n\n");
}

/** Step 1: create a task in CREATED state. */
async function createTask(models, { title, type, agentId, leadId, input, createdBy, scheduledFor }) {
  const agent = await models.Agent.findById(agentId);
  if (!agent) throw new Error("Agent not found");

  const task = new models.Task({
    title,
    type,
    agentId,
    leadId: leadId || null,
    input: input || {},
    createdBy: createdBy || "planner",
    requiresApproval: agent.requiresApprovalForExternalActions,
    scheduledFor: scheduledFor || null
  });
  task.pushHistory("CREATED", "Task created", createdBy || "planner");
  await task.save();
  return task;
}

/** Step 2: assign + run the agent's reasoning to produce output. */
async function processTask(models, taskId) {
  const task = await models.Task.findById(taskId);
  if (!task) throw new Error("Task not found");
  const agent = await models.Agent.findById(task.agentId);
  if (!agent) throw new Error("Agent not found");

  assertTransition(task.status, "ASSIGNED");
  task.pushHistory("ASSIGNED", `Assigned to ${agent.name}`, "system");
  await task.save();

  assertTransition(task.status, "PROCESSING");
  task.pushHistory("PROCESSING", "Agent generating output", agent.name);
  await task.save();

  try {
    const systemPrompt = await buildContext(models, agent);
    const userPrompt = typeof task.input === "string" ? task.input : JSON.stringify(task.input, null, 2);
    const fullUserPrompt = `Task: ${task.title} (${task.type})\nInput:\n${userPrompt}`;

    task.promptContext = { systemPrompt, userPrompt: fullUserPrompt };

    const { text, tokensUsed, costUsd, elapsedMs } = await modelRouter.runCompletion(agent, {
      systemPrompt,
      userPrompt: fullUserPrompt
    });

    task.output = { text };
    task.tokensUsed += tokensUsed;
    task.cost += costUsd;

    agent.metrics.totalTokens += tokensUsed;
    agent.metrics.totalCostUsd += costUsd;
    agent.metrics.avgResponseMs =
      (agent.metrics.avgResponseMs * agent.metrics.tasksCompleted + elapsedMs) / (agent.metrics.tasksCompleted + 1);

    if (task.requiresApproval) {
      assertTransition(task.status, "WAITING_APPROVAL");
      task.pushHistory("WAITING_APPROVAL", "Awaiting human approval before external action", agent.name);
      task.externalAction.action = task.input?.action || "send_message";
      task.externalAction.parameters = task.input?.parameters || {};
    } else {
      assertTransition(task.status, "COMPLETED");
      task.pushHistory("COMPLETED", "No approval required; marked complete", agent.name);
      agent.metrics.tasksCompleted += 1;
    }

    await task.save();
    await agent.save();
    if (task.status === "COMPLETED") {
      await tryAutoAssign(models, task, agent);
      await tryAutoCreateLeads(models, task, agent);
      await advancePipeline(models, task);
    }
    return task;
  } catch (err) {
    task.error = err.message;
    assertTransition(task.status, "FAILED");
    task.pushHistory("FAILED", err.message, "system");
    agent.metrics.tasksFailed += 1;
    await task.save();
    await agent.save();
    throw err;
  }
}

/** Step 3: human approves / edits / rejects a WAITING_APPROVAL task. */
async function reviewTask(models, taskId, { decision, editedContent, reviewer }) {
  const task = await models.Task.findById(taskId);
  if (!task) throw new Error("Task not found");
  if (task.status !== "WAITING_APPROVAL") {
    throw new Error(`Task is not awaiting approval (current status: ${task.status})`);
  }
  const agent = await models.Agent.findById(task.agentId);

  task.approval.reviewer = reviewer || "human";
  task.approval.reviewedAt = new Date();

  if (decision === "reject") {
    task.approval.status = "rejected";
    assertTransition(task.status, "REJECTED");
    task.pushHistory("REJECTED", "Rejected by reviewer", reviewer || "human");
    if (agent) {
      agent.metrics.tasksRejected += 1;
      await agent.save();
    }
    await task.save();
    return task;
  }

  if (decision === "edit") {
    task.approval.status = "edited";
    task.approval.editedContent = editedContent;
    task.output = { ...task.output, text: editedContent };
  } else {
    task.approval.status = "approved";
  }

  assertTransition(task.status, "APPROVED");
  task.pushHistory("APPROVED", "Approved by reviewer", reviewer || "human");
  if (agent) {
    agent.metrics.tasksApproved += 1;
    await agent.save();
  }
  await task.save();

  if (task.scheduledFor && task.scheduledFor > new Date()) {
    return task;
  }

  return executeTask(models, task._id);
}

/** Step 4: send the approved action out for real execution. Email only. */
async function executeTask(models, taskId) {
  const task = await models.Task.findById(taskId);
  if (!task) throw new Error("Task not found");

  assertTransition(task.status, "EXECUTING");
  task.pushHistory("EXECUTING", "Sending for execution", "system");
  await task.save();

  const agent = await models.Agent.findById(task.agentId);
  const action = task.externalAction.action || "noop";
  const parameters = { ...task.externalAction.parameters, content: task.output?.text };
  const channel = parameters.channel;

  let result;
  if (action === "send_message" && channel === "email") {
    result = await emailSender.sendSmtp(models.Integration, parameters);
  } else if (action === "send_message" && channel === "microsoft365") {
    result = await emailSender.sendMicrosoft365(models.Integration, parameters);
  } else {
    result = {
      success: false,
      error: `No execution path for action "${action}" / channel "${channel}". Only send_message with channel "email" or "microsoft365" is supported.`
    };
  }

  task.externalAction.result = result;

  if (result.success) {
    const finalStatus = result.awaitingResponse ? "WAITING_RESPONSE" : "COMPLETED";
    assertTransition(task.status, finalStatus);
    task.pushHistory(finalStatus, "Execution succeeded", "system");
    if (finalStatus === "COMPLETED" && agent) {
      agent.metrics.tasksCompleted += 1;
      await agent.save();
    }
  } else {
    task.error = result.error || "Execution failed";
    assertTransition(task.status, "FAILED");
    task.pushHistory("FAILED", task.error, "system");
    if (agent) {
      agent.metrics.tasksFailed += 1;
      await agent.save();
    }
  }

  await task.save();
  if (task.status === "COMPLETED") await advancePipeline(models, task);
  return task;
}

/** Used by the response-monitoring scheduler to resolve WAITING_RESPONSE tasks. */
async function resolveWaitingResponse(models, taskId, { outcome, note }) {
  const task = await models.Task.findById(taskId);
  if (!task || task.status !== "WAITING_RESPONSE") return null;

  const finalStatus = outcome === "failed" ? "FAILED" : "COMPLETED";
  assertTransition(task.status, finalStatus);
  task.pushHistory(finalStatus, note || "Resolved by response monitor", "scheduler");
  await task.save();
  if (task.status === "COMPLETED") await advancePipeline(models, task);
  return task;
}

/** Picks up APPROVED tasks whose scheduledFor date has arrived and runs them. */
async function publishScheduledTasks(models) {
  const due = await models.Task.find({ status: "APPROVED", scheduledFor: { $ne: null, $lte: new Date() } });
  for (const task of due) {
    await executeTask(models, task._id).catch((err) =>
      console.error(`[taskEngine] scheduled execution failed for task ${task._id}:`, err.message)
    );
  }
  return due.length;
}

/**
 * Lets a Planner (or any agent) actually create and assign tasks to other
 * agents, instead of just describing a plan for a human to act on manually.
 * Opt-in per agent via roleConfig.canAssignTasks. The agent's context (see
 * buildContext above) already lists every available agent by name, so it
 * can pick real ones. This does NOT bypass approval — each created task
 * still goes through its own agent's normal requiresApproval check.
 */
async function tryAutoAssign(models, task, agent) {
  if (!agent.roleConfig?.canAssignTasks) return;
  const text = task.output?.text || "";
  const match = text.match(/\{[\s\S]*"assignments"[\s\S]*\}/);
  if (!match) return;

  let parsed;
  try {
    parsed = JSON.parse(match[0]);
  } catch {
    task.pushHistory(task.status, "Attempted to assign tasks but the assignments block wasn't valid JSON.", agent.name);
    await task.save();
    return;
  }

  const assignments = Array.isArray(parsed.assignments) ? parsed.assignments : [];
  for (const a of assignments) {
    if (!a?.agentName) continue;
    try {
      const targetAgent = await models.Agent.findOne({ name: a.agentName, active: true });
      if (!targetAgent) {
        task.pushHistory(task.status, `Could not assign to "${a.agentName}" — no active agent with that exact name.`, agent.name);
        continue;
      }
      const newTask = await createTask(models, {
        title: a.title || `${targetAgent.name} — assigned by ${agent.name}`,
        type: targetAgent.taskTypes?.[0] || "pipeline_step",
        agentId: targetAgent._id,
        leadId: task.leadId || null,
        createdBy: agent.name,
        input: await withDefaultSendParams(models, task.leadId, { text: a.input || "" })
      });
      await processTask(models, newTask._id);
      task.pushHistory(task.status, `Assigned "${newTask.title}" to ${targetAgent.name}`, agent.name, newTask._id);
    } catch (err) {
      task.pushHistory(task.status, `Assignment to "${a.agentName}" failed: ${err.message}`, agent.name);
    }
  }
  await task.save();
}

/**
 * Lets a "suspect scan"-style agent actually create real Lead records,
 * instead of just describing suspects in text for a human to retype into
 * the Leads tab. Opt-in via roleConfig.canCreateLeads. For each lead it
 * creates, if this agent has a pipelineNextAgentId configured, that next
 * step runs automatically for that specific new lead — the same field
 * that's already used for one-lead-at-a-time chaining just gets reused
 * here to kick off a fresh chain per newly discovered lead.
 */
async function tryAutoCreateLeads(models, task, agent) {
  if (!agent.roleConfig?.canCreateLeads) return;
  const text = task.output?.text || "";
  const match = text.match(/\{[\s\S]*"leads"[\s\S]*\}/);
  if (!match) return;

  let parsed;
  try {
    parsed = JSON.parse(match[0]);
  } catch {
    task.pushHistory(task.status, "Attempted to create leads but the leads block wasn't valid JSON.", agent.name);
    await task.save();
    return;
  }

  const leads = Array.isArray(parsed.leads) ? parsed.leads : [];
  for (const l of leads) {
    if (!l?.company || !l?.category) continue;
    try {
      const lead = await models.Lead.create({
        company: l.company,
        category: l.category,
        vertical: l.vertical || "",
        contact: l.contact || {},
        status: "SUSPECT"
      });
      task.pushHistory(task.status, `Created lead "${lead.company}"`, agent.name);

      if (agent.pipelineNextAgentId) {
        const nextAgent = await models.Agent.findOne({ _id: agent.pipelineNextAgentId, active: true });
        if (nextAgent) {
          const nextTask = await createTask(models, {
            title: `${nextAgent.name} — pipeline step (lead ${lead._id})`,
            type: nextAgent.taskTypes?.[0] || "pipeline_step",
            agentId: nextAgent._id,
            leadId: lead._id,
            createdBy: "pipeline",
            input: await withDefaultSendParams(models, lead._id, { text: JSON.stringify(l), __pipelineDepth: 1 })
          });
          await processTask(models, nextTask._id);
          task.pushHistory(
            task.status,
            `Chained "${nextTask.title}" to ${nextAgent.name} for new lead "${lead.company}"`,
            agent.name,
            nextTask._id
          );
        }
      }
    } catch (err) {
      task.pushHistory(task.status, `Could not create lead "${l.company}": ${err.message}`, agent.name);
    }
  }
  await task.save();
}

/**
 * Pipeline auto-chaining. Called after any task reaches COMPLETED. If the
 * task is linked to a Lead and its agent has pipeline settings configured,
 * this updates the Lead's stage and/or automatically creates + runs the next
 * agent's task. Approval gates on the next agent (if any) still apply.
 */
async function advancePipeline(models, task) {
  if (!task.leadId) return;
  const agent = await models.Agent.findById(task.agentId);
  if (!agent) return;

  if (agent.pipelineLeadStatus) {
    await models.Lead.findByIdAndUpdate(task.leadId, { status: agent.pipelineLeadStatus });
  }

  if (!agent.pipelineNextAgentId) return;

  const depth = (task.input && task.input.__pipelineDepth) || 0;
  if (depth >= 20) {
    console.error(`[taskEngine] pipeline depth limit hit for lead ${task.leadId} — stopping auto-chain`);
    return;
  }

  const nextAgent = await models.Agent.findOne({ _id: agent.pipelineNextAgentId, active: true });
  if (!nextAgent) return;

  try {
    const nextTask = await createTask(models, {
      title: `${nextAgent.name} — pipeline step (lead ${task.leadId})`,
      type: nextAgent.taskTypes?.[0] || "pipeline_step",
      agentId: nextAgent._id,
      leadId: task.leadId,
      createdBy: "pipeline",
      input: await withDefaultSendParams(models, task.leadId, { text: task.output?.text, __pipelineDepth: depth + 1 })
    });
    await processTask(models, nextTask._id);
    task.pushHistory(task.status, `Auto-chained to "${nextTask.title}" (${nextAgent.name})`, "pipeline", nextTask._id);
    await task.save();
  } catch (err) {
    console.error(`[taskEngine] pipeline auto-chain failed for lead ${task.leadId}:`, err.message);
  }
}

module.exports = {
  createTask,
  processTask,
  reviewTask,
  executeTask,
  resolveWaitingResponse,
  publishScheduledTasks,
  advancePipeline,
  tryAutoAssign,
  tryAutoCreateLeads,
  buildContext
};