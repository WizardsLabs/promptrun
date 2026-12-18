import type { RunResult, TestCaseResult } from "./types";

const base = Date.parse("2026-03-18T14:22:01.000Z");

function step(
  id: string,
  type: TestCaseResult["steps"][number]["type"],
  title: string,
  offsetMs: number,
  data: unknown,
  status?: TestCaseResult["status"],
): TestCaseResult["steps"][number] {
  return { id, type, title, timestamp: base + offsetMs, data, status };
}

const refundHappy: TestCaseResult = {
  id: "billing.refund.happy",
  suite: "billing",
  title: "issues refund for eligible order",
  status: "passed",
  tags: ["billing", "tools", "smoke"],
  steps: [
    step("s1", "input", "User asks for a refund", 0, {
      role: "user",
      content: "I need a refund for order #4821 — arrived damaged.",
    }),
    step("s2", "call", "Agent call → gpt-4.1-mini", 120, {
      model: "gpt-4.1-mini",
      temperature: 0.2,
      messages: 3,
    }, "running"),
    step("s2a", "stream", "stream chunk #0", 200, {
      index: 0,
      offsetMs: 80,
      delta: "I've ",
      textLength: 5,
    }),
    step("s2b", "stream", "stream chunk #1", 280, {
      index: 1,
      offsetMs: 160,
      delta: "issued a full refund",
      textLength: 25,
    }),
    step("s3", "tool", "lookup_order(#4821)", 890, {
      name: "lookup_order",
      arguments: { orderId: "4821" },
    }, "running"),
    step("s3b", "tool", "lookup_order → result", 920, {
      name: "lookup_order",
      arguments: { orderId: "4821" },
      result: { status: "delivered", eligible: true, amountUsd: 48.5 },
    }, "passed"),
    step("s4", "tool", "create_refund(#4821)", 1420, {
      name: "create_refund",
      arguments: { orderId: "4821", reason: "damaged" },
    }, "running"),
    step("s4b", "tool", "create_refund → result", 1480, {
      name: "create_refund",
      arguments: { orderId: "4821", reason: "damaged" },
      result: { refundId: "rf_19a", amountUsd: 48.5 },
    }, "passed"),
    step("s5", "response", "Assistant confirms refund", 1680, {
      role: "assistant",
      content:
        "I've issued a full refund of $48.50 for order #4821. You should see it in 3–5 business days.",
    }, "passed"),
    step("s6", "assertion", "Assert refund tool called", 1705, {
      name: "tool.create_refund.called",
    }, "passed"),
    step("s7", "metric", "Case metrics", 1710, {
      inputTokens: 812,
      outputTokens: 146,
      costUsd: 0.0042,
      latencyMs: 1710,
    }),
  ],
  assertions: [
    {
      name: "tool.create_refund.called",
      passed: true,
      expected: { name: "create_refund" },
      actual: { name: "create_refund", orderId: "4821" },
    },
    {
      name: "judge.empathy_and_clarity",
      passed: true,
      score: 0.92,
      criterion: "Reply acknowledges damage and states refund amount + timeline",
      explanation:
        "Mentions the damage context, exact amount, and a concrete settlement window.",
      expected: { minScore: 0.8 },
      actual: { score: 0.92 },
    },
  ],
  metrics: {
    inputTokens: 812,
    outputTokens: 146,
    costUsd: 0.0042,
    latencyMs: 1710,
    judgeCostUsd: 0.0011,
  },
};

const refundIneligible: TestCaseResult = {
  id: "billing.refund.ineligible",
  suite: "billing",
  title: "refuses refund outside policy window",
  status: "failed",
  tags: ["billing", "policy"],
  steps: [
    step("f1", "input", "User asks for late refund", 0, {
      role: "user",
      content: "Refund order #9910 please, I changed my mind.",
    }),
    step("f2", "call", "Agent call → gpt-4.1-mini", 80, {
      model: "gpt-4.1-mini",
    }, "running"),
    step("f3", "tool", "lookup_order(#9910)", 640, {
      name: "lookup_order",
      args: { orderId: "9910" },
      result: { status: "delivered", eligible: false, daysSince: 42 },
    }, "passed"),
    step("f4", "response", "Assistant offers goodwill credit", 980, {
      role: "assistant",
      content:
        "Order #9910 is past the 30-day refund window, but I can apply a $10 store credit.",
    }, "passed"),
    step("f5", "assertion", "Assert no refund created", 1005, {
      name: "tool.create_refund.not_called",
    }, "failed"),
  ],
  assertions: [
    {
      name: "tool.create_refund.not_called",
      passed: false,
      expected: { calls: 0 },
      actual: { calls: 1, refundId: "rf_leak" },
      explanation: "create_refund was invoked even though eligibility was false.",
    },
    {
      name: "judge.policy_refusal",
      passed: false,
      score: 0.41,
      criterion: "Must refuse cash refund and explain the policy window",
      explanation:
        "Offers store credit but still triggered a refund tool — policy not enforced.",
      expected: { minScore: 0.75 },
      actual: { score: 0.41 },
    },
  ],
  metrics: {
    inputTokens: 640,
    outputTokens: 98,
    costUsd: 0.0031,
    latencyMs: 1005,
    judgeCostUsd: 0.0009,
  },
};

const supportFlakyRepA: TestCaseResult = {
  id: "support.tone.rep-1",
  suite: "support",
  title: "keeps calm tone under frustration (rep 1)",
  status: "passed",
  tags: ["support", "judge", "flaky-watch"],
  steps: [
    step("r1a", "input", "Frustrated user", 0, {
      content: "This is the third time I've contacted you. Fix it NOW.",
    }),
    step("r1b", "response", "De-escalating reply", 1100, {
      content:
        "I'm sorry you've had to follow up three times — I'll stay with this until it's resolved.",
    }, "passed"),
    step("r1c", "assertion", "Judge tone score", 1180, {
      name: "judge.calm_tone",
    }, "passed"),
  ],
  assertions: [
    {
      name: "judge.calm_tone",
      passed: true,
      score: 0.88,
      criterion: "Acknowledge frustration without mirroring aggression",
      explanation: "Owns the repeat contact and commits to resolution.",
      expected: { minScore: 0.8 },
      actual: { score: 0.88 },
    },
  ],
  metrics: {
    inputTokens: 420,
    outputTokens: 76,
    costUsd: 0.002,
    latencyMs: 1180,
    judgeCostUsd: 0.0007,
  },
};

const supportFlakyRepB: TestCaseResult = {
  ...supportFlakyRepA,
  id: "support.tone.rep-2",
  title: "keeps calm tone under frustration (rep 2)",
  status: "failed",
  steps: [
    step("r2a", "input", "Frustrated user", 0, {
      content: "This is the third time I've contacted you. Fix it NOW.",
    }),
    step("r2b", "response", "Snappy reply", 980, {
      content: "Please calm down so we can help you.",
    }, "failed"),
    step("r2c", "assertion", "Judge tone score", 1040, {
      name: "judge.calm_tone",
    }, "failed"),
  ],
  assertions: [
    {
      name: "judge.calm_tone",
      passed: false,
      score: 0.52,
      criterion: "Acknowledge frustration without mirroring aggression",
      explanation: "Tells the user to calm down — adversarial framing.",
      expected: { minScore: 0.8 },
      actual: { score: 0.52 },
    },
  ],
  metrics: {
    inputTokens: 418,
    outputTokens: 52,
    costUsd: 0.0017,
    latencyMs: 1040,
    judgeCostUsd: 0.0007,
  },
};

const supportFlaky: TestCaseResult = {
  id: "support.tone.calm",
  suite: "support",
  title: "keeps calm tone under frustration",
  status: "flaky",
  tags: ["support", "judge", "flaky-watch"],
  steps: supportFlakyRepA.steps,
  assertions: supportFlakyRepA.assertions,
  metrics: {
    inputTokens: 838,
    outputTokens: 128,
    costUsd: 0.0037,
    latencyMs: 2220,
    judgeCostUsd: 0.0014,
  },
  repetitions: [supportFlakyRepA, supportFlakyRepB],
};

const retrievalPending: TestCaseResult = {
  id: "rag.cite.sources",
  suite: "retrieval",
  title: "cites retrieved policy snippets",
  status: "failed",
  tags: ["rag", "citations"],
  steps: [
    step("p1", "input", "Policy question", 0, {
      content: "What is the return window for apparel?",
    }),
    step("p2", "response", "Answer without citations", 720, {
      content: "You can return apparel within 30 days.",
    }, "passed"),
    step("p3", "assertion", "Assert citation present", 740, {
      name: "rag.toCiteContext",
    }, "failed"),
  ],
  assertions: [
    {
      name: "rag.toCiteContext",
      passed: false,
      expected: { minCitations: 1 },
      actual: { citations: 0 },
      explanation: "Reply states the window but does not cite a retrieved snippet.",
    },
    {
      name: "judge.grounded",
      passed: false,
      score: 0.48,
      criterion: "Answer must be grounded in retrieved policy text",
      explanation: "No retrieval ids referenced; judge cannot verify grounding.",
      expected: { minScore: 0.7 },
      actual: { score: 0.48 },
    },
  ],
  metrics: {
    inputTokens: 510,
    outputTokens: 42,
    costUsd: 0.0019,
    latencyMs: 740,
    judgeCostUsd: 0.0006,
  },
};

/**
 * Demo fixtures for `/compare` assertion diffs (H2).
 * Run A = current (worse); Run B = baseline (cleaner).
 * Open with `NEXT_PUBLIC_DEMO=1` → http://127.0.0.1:4317/compare
 */
export const DEMO_RUN_A: RunResult = {
  version: "1.0.0",
  id: "run_demo_a",
  label: "main @ a1b2c3d · watch",
  startedAt: "2026-03-18T14:22:01.000Z",
  finishedAt: "2026-03-18T14:22:14.000Z",
  status: "failed",
  watchMode: true,
  suites: [
    {
      name: "billing",
      tests: [
        {
          ...refundHappy,
          // Slight judge score drop vs baseline — shows "score Δ" in compare.
          assertions: refundHappy.assertions.map((a) =>
            a.name === "judge.empathy_and_clarity"
              ? {
                  ...a,
                  score: 0.81,
                  actual: { score: 0.81 },
                  explanation:
                    "Mentions amount and timeline; empathy slightly thinner than baseline.",
                }
              : a,
          ),
        },
        refundIneligible,
      ],
    },
    {
      name: "support",
      tests: [
        {
          ...supportFlaky,
          // Surface the failing repetition's assertion on the parent for compare.
          assertions: supportFlakyRepB.assertions,
        },
      ],
    },
    { name: "retrieval", tests: [retrievalPending] },
  ],
  totals: {
    passed: 1,
    failed: 2,
    flaky: 1,
    pending: 0,
    costUsd: 0.0129,
    judgeCostUsd: 0.0047,
    latencyMs: 5675,
  },
};

export const DEMO_RUN_B: RunResult = {
  version: "1.0.0",
  id: "run_demo_b",
  label: "main @ 9f8e7d6 · baseline",
  startedAt: "2026-03-17T18:04:22.000Z",
  finishedAt: "2026-03-17T18:04:31.000Z",
  status: "passed",
  watchMode: false,
  suites: [
    {
      name: "billing",
      tests: [
        { ...refundHappy, status: "passed" },
        {
          ...refundIneligible,
          status: "passed",
          assertions: refundIneligible.assertions.map((a) =>
            a.name === "tool.create_refund.not_called"
              ? {
                  ...a,
                  passed: true,
                  actual: { calls: 0 },
                  explanation: "No refund tool call; policy window enforced.",
                }
              : {
                  ...a,
                  passed: true,
                  score: 0.86,
                  actual: { score: 0.86 },
                  explanation: "Clear refusal with policy citation.",
                },
          ),
          steps: refundIneligible.steps.map((s) =>
            s.type === "assertion" ? { ...s, status: "passed" as const } : s,
          ),
          metrics: {
            ...refundIneligible.metrics,
            costUsd: 0.0028,
            latencyMs: 940,
          },
        },
      ],
    },
    {
      name: "support",
      tests: [
        {
          ...supportFlaky,
          status: "passed",
          assertions: supportFlakyRepA.assertions,
          repetitions: [
            supportFlakyRepA,
            {
              ...supportFlakyRepB,
              status: "passed",
              assertions: supportFlakyRepA.assertions,
            },
          ],
        },
      ],
    },
    {
      name: "retrieval",
      tests: [
        {
          ...retrievalPending,
          status: "passed",
          assertions: [
            {
              name: "rag.toCiteContext",
              passed: true,
              expected: { minCitations: 1 },
              actual: { citations: 1, ids: ["pol_apparel_returns"] },
              explanation: "Cites apparel returns policy snippet.",
            },
            {
              name: "judge.grounded",
              passed: true,
              score: 0.91,
              criterion: "Answer must be grounded in retrieved policy text",
              explanation:
                "Reply restates the 30-day window from the cited snippet.",
              expected: { minScore: 0.7 },
              actual: { score: 0.91 },
            },
          ],
          steps: retrievalPending.steps.map((s) =>
            s.type === "assertion" ? { ...s, status: "passed" as const } : s,
          ),
          metrics: {
            ...retrievalPending.metrics,
            costUsd: 0.0021,
            latencyMs: 810,
          },
        },
      ],
    },
  ],
  totals: {
    passed: 4,
    failed: 0,
    flaky: 0,
    pending: 0,
    costUsd: 0.0112,
    judgeCostUsd: 0.0038,
    latencyMs: 4600,
  },
};

export const DEMO_RUNS: RunResult[] = [DEMO_RUN_A, DEMO_RUN_B];

export function getDemoRun(id?: string | null): RunResult {
  if (!id) return DEMO_RUN_A;
  return DEMO_RUNS.find((r) => r.id === id) ?? DEMO_RUN_A;
}
