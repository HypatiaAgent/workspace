const axios = require("axios");
const ModelAccount = require("../models/ModelAccount");

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

/**
 * Picks an account for a given agent: uses the agent's pinned account if set
 * and under its daily limit, otherwise falls back to the account with the
 * most remaining quota. This is how quota gets distributed across multiple
 * OpenRouter keys and tracked per-account.
 */
async function pickAccount(agent) {
  if (agent.accountId) {
    const pinned = await ModelAccount.findById(agent.accountId);
    if (pinned && pinned.active) {
      pinned.resetIfNeeded();
      if (pinned.usageToday < pinned.dailyLimit) return pinned;
    }
  }

  const candidates = await ModelAccount.find({ active: true });
  let best = null;
  for (const acc of candidates) {
    acc.resetIfNeeded();
    const remaining = acc.dailyLimit - acc.usageToday;
    if (remaining <= 0) continue;
    if (!best || remaining > best.dailyLimit - best.usageToday) best = acc;
  }
  return best;
}

/**
 * Runs a chat completion for an agent through OpenRouter, using whichever
 * account has quota. Returns { text, tokensUsed, costUsd, accountId }.
 */
async function runCompletion(agent, { systemPrompt, userPrompt }) {
  const account = await pickAccount(agent);
  if (!account) {
    throw new Error("No OpenRouter account with remaining daily quota is available.");
  }

  const start = Date.now();
  let response;
  try {
    response = await axios.post(
      OPENROUTER_URL,
      {
        model: agent.modelId,
        temperature: agent.temperature,
        messages: [
          { role: "system", content: systemPrompt || agent.systemPrompt || "" },
          { role: "user", content: userPrompt }
        ]
      },
      {
        headers: {
          Authorization: `Bearer ${account.apiKey}`,
          "Content-Type": "application/json"
        },
        timeout: 60000
      }
    );
  } catch (err) {
    const msg = err.response?.data?.error?.message || err.message;
    throw new Error(`OpenRouter request failed (account "${account.name}"): ${msg}`);
  }

  const elapsedMs = Date.now() - start;
  const data = response.data;
  const text = data.choices?.[0]?.message?.content ?? "";
  const usage = data.usage || {};
  const tokensUsed = (usage.prompt_tokens || 0) + (usage.completion_tokens || 0);
  // OpenRouter returns cost estimates on some plans; default to 0 if absent.
  const costUsd = data.usage?.total_cost ?? 0;

  account.resetIfNeeded();
  account.usageToday += 1;
  account.totalRequests += 1;
  account.totalTokens += tokensUsed;
  account.totalCostUsd += costUsd;
  await account.save();

  return { text, tokensUsed, costUsd, accountId: account._id, elapsedMs };
}

module.exports = { runCompletion, pickAccount };
