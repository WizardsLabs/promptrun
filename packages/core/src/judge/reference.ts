import type { JudgeConfig } from "../types/config.js";
import {
  FACTUALITY_PASS,
  mockClosedQA,
  mockFactualityLabel,
  type FactualityLabel,
} from "../assert/reference.js";
import {
  completeJudge,
  failClosed,
  resolveProvider,
} from "./complete.js";

export interface FactualityResult {
  label: FactualityLabel;
  passed: boolean;
  rationale: string;
  costUsd: number;
}

export interface ClosedQAResult {
  passed: boolean;
  score: number;
  rationale: string;
  costUsd: number;
}

function parseLabel(raw: string): FactualityLabel | null {
  const match = raw.toUpperCase().match(/\b([A-E])\b/);
  return match ? (match[1] as FactualityLabel) : null;
}

export async function gradeFactuality(
  answer: string,
  reference: string,
  cfg: JudgeConfig = {},
): Promise<FactualityResult> {
  const provider = resolveProvider(cfg) ?? "mock";
  if (provider === "mock") {
    const mock = mockFactualityLabel(answer, reference);
    return {
      ...mock,
      passed: FACTUALITY_PASS.has(mock.label),
      costUsd: 0,
    };
  }
  const prompt = [
    "Compare the submitted answer with the expert reference.",
    "Reply JSON: {\"label\":\"A\"|\"B\"|\"C\"|\"D\"|\"E\",\"rationale\":string}",
    "A subset and consistent. B superset and consistent. C same details.",
    "D disagreement. E differences that do not matter for factuality.",
    "",
    `REFERENCE:\n${reference}`,
    "",
    `ANSWER:\n${answer}`,
  ].join("\n");
  const completion = await completeJudge(prompt, cfg);
  if (!completion.ok) {
    const reason = completion.error ?? "factuality judge failed";
    if (failClosed(cfg, provider)) {
      return {
        label: "D",
        passed: false,
        rationale: `judge failed closed: ${reason}`,
        costUsd: 0,
      };
    }
    const mock = mockFactualityLabel(answer, reference);
    return { ...mock, passed: FACTUALITY_PASS.has(mock.label), costUsd: 0 };
  }
  let label: FactualityLabel | null = null;
  let rationale = completion.content;
  try {
    const parsed = JSON.parse(completion.content) as {
      label?: string;
      rationale?: string;
    };
    label = parsed.label ? parseLabel(parsed.label) : parseLabel(completion.content);
    if (parsed.rationale) rationale = parsed.rationale;
  } catch {
    label = parseLabel(completion.content);
  }
  if (!label) {
    if (failClosed(cfg, provider)) {
      return {
        label: "D",
        passed: false,
        rationale: "judge failed closed: factuality label missing",
        costUsd: completion.costUsd,
      };
    }
    const mock = mockFactualityLabel(answer, reference);
    return { ...mock, passed: FACTUALITY_PASS.has(mock.label), costUsd: 0 };
  }
  return {
    label,
    passed: FACTUALITY_PASS.has(label),
    rationale,
    costUsd: completion.costUsd,
  };
}

export async function gradeClosedQA(
  answer: string,
  input: string,
  expected: string,
  cfg: JudgeConfig = {},
): Promise<ClosedQAResult> {
  const provider = resolveProvider(cfg) ?? "mock";
  if (provider === "mock") {
    return { ...mockClosedQA(answer, expected), costUsd: 0 };
  }
  const prompt = [
    "Closed QA grade. Decide whether the answer is correct for the question, using the expected answer.",
    "Reply JSON: {\"score\":number,\"passed\":boolean,\"rationale\":string}",
    "",
    `QUESTION:\n${input}`,
    "",
    `EXPECTED:\n${expected}`,
    "",
    `ANSWER:\n${answer}`,
  ].join("\n");
  const completion = await completeJudge(prompt, cfg);
  if (!completion.ok) {
    const reason = completion.error ?? "closed QA judge failed";
    if (failClosed(cfg, provider)) {
      return {
        passed: false,
        score: 0,
        rationale: `judge failed closed: ${reason}`,
        costUsd: 0,
      };
    }
    return { ...mockClosedQA(answer, expected), costUsd: 0 };
  }
  try {
    const parsed = JSON.parse(completion.content) as {
      score?: number;
      passed?: boolean;
      rationale?: string;
    };
    const score = typeof parsed.score === "number" ? parsed.score : 0;
    return {
      passed: parsed.passed ?? score >= 0.5,
      score,
      rationale: parsed.rationale ?? completion.content,
      costUsd: completion.costUsd,
    };
  } catch {
    if (failClosed(cfg, provider)) {
      return {
        passed: false,
        score: 0,
        rationale: "judge failed closed: closed QA returned no JSON",
        costUsd: completion.costUsd,
      };
    }
    return { ...mockClosedQA(answer, expected), costUsd: 0 };
  }
}
