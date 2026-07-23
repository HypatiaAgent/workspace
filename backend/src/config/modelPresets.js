// Curated preset list shown in the dashboard's Models page. Agents are never
// hard-coded to a provider or model id — this is just a convenience picker.
// Any custom OpenRouter model id can also be typed in directly.
module.exports = [
  { label: "GPT-OSS-120B", modelId: "openai/gpt-oss-120b" },
  { label: "GPT-OSS-20B", modelId: "openai/gpt-oss-20b" },
  { label: "Qwen (latest, free)", modelId: "qwen/qwen3-235b-a22b:free" },
  { label: "DeepSeek (free)", modelId: "deepseek/deepseek-chat-v3.1:free" },
  { label: "Gemma (free)", modelId: "google/gemma-3-27b-it:free" },
  { label: "Nemotron (free)", modelId: "nvidia/nemotron-nano-9b-v2:free" }
];
