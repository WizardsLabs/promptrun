import type { JudgeConfig } from "../types/config.js";
import { estimateCostUsd, estimateTokens } from "../engine/metrics.js";
import { mockJudgePass, mockJudgeScore } from "./mock.js";

export { mockJudgePass, mockJudgeScore } from "./mock.js";
export { embed, similarity, cosineSimilarity, mockEmbed } from "./embeddings.js";

export interface JudgeResult {
  passed: boolean;
  score: number;
  rationale: string;
  costUsd: number;
  votes?: boolean[];
}

function resolveProvider(cfg?: JudgeConfig): JudgeConfig["provider"] {
  if (cfg?.provider && cfg.provider !== "mock") return cfg.provider;
  if (cfg?.apiKey || process.env.OPENAI_API_KEY) return "openai";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (process.env.OLLAMA_HOST || process.env.OLLAMA_BASE_URL) return "ollama";
  return "mock";
}

async function callOpenAI(
  response: string,
  criterion: string,
  cfg: JudgeConfig,
): Promise<{ passed: boolean; score: number; rationale: string; costUsd: number }> {
  const apiKey = cfg.apiKey ?? process.env.OPENAI_API_KEY;
  if (!apiKey) {
    const score = mockJudgeScore(response, criterion);
    return {
      passed: score >= 0.5,
      score,
      rationale: "mock fallback (no API key)",
      costUsd: 0,
    };
  }
  const model = cfg.model ?? "gpt-4o-mini";
  const baseUrl = cfg.baseUrl ?? "https://api.openai.com/v1";
  const prompt = `You are a strict LLM output judge. Score 0-1 whether the RESPONSE satisfies the CRITERION. Reply JSON: {"score":number,"passed":boolean,"rationale":string}\n\nCRITERION:\n${criterion}\n\nRESPONSE:\n${response}`;
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: cfg.temperature ?? 0,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) {
    const score = mockJudgeScore(response, criterion);
    return {
      passed: score >= 0.5,
      score,
      rationale: `mock fallback (HTTP ${res.status})`,
      costUsd: 0,
    };
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const content = data.choices?.[0]?.message?.content ?? "{}";
  let parsed: { score?: number; passed?: boolean; rationale?: string } = {};
  try {
    parsed = JSON.parse(content);
  } catch {
    parsed = {};
  }
  const score = typeof parsed.score === "number" ? parsed.score : mockJudgeScore(response, criterion);
  const pt = data.usage?.prompt_tokens ?? estimateTokens(prompt);
  const ct = data.usage?.completion_tokens ?? estimateTokens(content);
  return {
    passed: parsed.passed ?? score >= 0.5,
    score,
    rationale: parsed.rationale ?? "",
    costUsd: estimateCostUsd(model, pt, ct),
  };
}

async function callAnthropic(
  response: string,
  criterion: string,
  cfg: JudgeConfig,
): Promise<{ passed: boolean; score: number; rationale: string; costUsd: number }> {
  const apiKey = cfg.apiKey ?? process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    const score = mockJudgeScore(response, criterion);
    return {
      passed: score >= 0.5,
      score,
      rationale: "mock fallback (no API key)",
      costUsd: 0,
    };
  }
  const model = cfg.model ?? "claude-3-5-haiku-latest";
  const prompt = `Score 0-1 whether RESPONSE satisfies CRITERION. Reply JSON only: {"score":number,"passed":boolean,"rationale":string}\nCRITERION: ${criterion}\nRESPONSE: ${response}`;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: 256,
      temperature: cfg.temperature ?? 0,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) {
    const score = mockJudgeScore(response, criterion);
    return {
      passed: score >= 0.5,
      score,
      rationale: `mock fallback (HTTP ${res.status})`,
      costUsd: 0,
    };
  }
  const data = (await res.json()) as {
    content?: Array<{ text?: string }>;
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  const content = data.content?.[0]?.text ?? "{}";
  let parsed: { score?: number; passed?: boolean; rationale?: string } = {};
  try {
    const match = content.match(/\{[\s\S]*\}/);
    parsed = JSON.parse(match?.[0] ?? "{}");
  } catch {
    parsed = {};
  }
  const score = typeof parsed.score === "number" ? parsed.score : mockJudgeScore(response, criterion);
  return {
    passed: parsed.passed ?? score >= 0.5,
    score,
    rationale: parsed.rationale ?? "",
    costUsd: estimateCostUsd(
      model,
      data.usage?.input_tokens ?? estimateTokens(prompt),
      data.usage?.output_tokens ?? estimateTokens(content),
    ),
  };
}

async function callOllama(
  response: string,
  criterion: string,
  cfg: JudgeConfig,
): Promise<{ passed: boolean; score: number; rationale: string; costUsd: number }> {
  const baseUrl =
    cfg.baseUrl ??
    process.env.OLLAMA_BASE_URL ??
    process.env.OLLAMA_HOST ??
    "http://127.0.0.1:11434";
  const model = cfg.model ?? "llama3.2";
  try {
    const res = await fetch(`${baseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        prompt: `JSON only {"score":0-1,"passed":bool,"rationale":str}. Criterion: ${criterion}. Response: ${response}`,
      }),
    });
    if (!res.ok) throw new Error(String(res.status));
    const data = (await res.json()) as { response?: string };
    const content = data.response ?? "{}";
    const match = content.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(match?.[0] ?? "{}") as {
      score?: number;
      passed?: boolean;
      rationale?: string;
    };
    const score = typeof parsed.score === "number" ? parsed.score : mockJudgeScore(response, criterion);
    return {
      passed: parsed.passed ?? score >= 0.5,
      score,
      rationale: parsed.rationale ?? "",
      costUsd: 0,
    };
  } catch {
    const score = mockJudgeScore(response, criterion);
    return {
      passed: score >= 0.5,
      score,
      rationale: "mock fallback (ollama unavailable)",
      costUsd: 0,
    };
  }
}

async function singleJudge(
  response: string,
  criterion: string,
  cfg: JudgeConfig,
): Promise<{ passed: boolean; score: number; rationale: string; costUsd: number }> {
  const provider = resolveProvider(cfg);
  if (provider === "openai") return callOpenAI(response, criterion, cfg);
  if (provider === "anthropic") return callAnthropic(response, criterion, cfg);
  if (provider === "ollama") return callOllama(response, criterion, cfg);
  const score = mockJudgeScore(response, criterion);
  return {
    passed: mockJudgePass(response, criterion),
    score,
    rationale: "deterministic mock judge",
    costUsd: 0,
  };
}

/** Judge with optional majority votes. */
export async function judge(
  response: string,
  criterion: string,
  cfg: JudgeConfig = {},
): Promise<JudgeResult> {
  const votes = Math.max(1, cfg.votes ?? 1);
  const results: Array<{ passed: boolean; score: number; rationale: string; costUsd: number }> = [];
  for (let i = 0; i < votes; i++) {
    results.push(await singleJudge(response, criterion, cfg));
  }
  const passVotes = results.map((r) => r.passed);
  const passedCount = passVotes.filter(Boolean).length;
  const passed = passedCount > votes / 2;
  const score = results.reduce((s, r) => s + r.score, 0) / results.length;
  const costUsd = results.reduce((s, r) => s + r.costUsd, 0);
  return {
    passed,
    score,
    rationale: results.map((r) => r.rationale).filter(Boolean).join("; ") || "ok",
    costUsd,
    votes: votes > 1 ? passVotes : undefined,
  };
}
