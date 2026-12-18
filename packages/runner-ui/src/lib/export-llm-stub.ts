import type { AssertionResult, TestCaseResult, TimelineStep } from "./types";

/** One ask/response pair reconstructed from timeline steps. */
export interface ExportedTurn {
  prompt: string;
  text: string;
  toolCalls: Array<{
    name: string;
    arguments: Record<string, unknown>;
    result?: unknown;
  }>;
}

export interface ExportLlmStubOptions {
  /** Override suite title in the generated file. */
  suiteName?: string;
  /** Override `target.fn` name. */
  targetName?: string;
}

function tsString(value: string): string {
  return JSON.stringify(value);
}

function tsValue(value: unknown, indent: string): string {
  const next = `${indent}  `;
  if (value === null) return "null";
  if (typeof value === "string") return tsString(value);
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    const lines = value.map((item) => `${next}${tsValue(item, next)},`);
    return `[\n${lines.join("\n")}\n${indent}]`;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return "{}";
    const lines = entries.map(
      ([k, v]) => `${next}${JSON.stringify(k)}: ${tsValue(v, next)},`,
    );
    return `{\n${lines.join("\n")}\n${indent}}`;
  }
  return tsString(String(value));
}

function stepContent(data: unknown): string | null {
  if (typeof data === "string" && data.trim()) return data;
  if (!data || typeof data !== "object") return null;
  const obj = data as Record<string, unknown>;
  if (typeof obj.content === "string" && obj.content.trim()) {
    return obj.content;
  }
  if (typeof obj.text === "string" && obj.text.trim()) return obj.text;
  if (typeof obj.prompt === "string" && obj.prompt.trim()) return obj.prompt;
  return null;
}

function toolFromStep(step: TimelineStep): ExportedTurn["toolCalls"][number] | null {
  if (!step.data || typeof step.data !== "object") return null;
  const obj = step.data as Record<string, unknown>;
  const name =
    typeof obj.name === "string"
      ? obj.name
      : typeof obj.tool === "string"
        ? obj.tool
        : null;
  if (!name) return null;
  const rawArgs =
    obj.arguments && typeof obj.arguments === "object" && !Array.isArray(obj.arguments)
      ? (obj.arguments as Record<string, unknown>)
      : obj.args && typeof obj.args === "object" && !Array.isArray(obj.args)
        ? (obj.args as Record<string, unknown>)
        : {};
  const call: ExportedTurn["toolCalls"][number] = {
    name,
    arguments: rawArgs,
  };
  if ("result" in obj) call.result = obj.result;
  return call;
}

/**
 * Reconstruct user/assistant turns from UI timeline steps
 * (`input` / `tool` / `response`). Call/metric/assertion steps are ignored.
 */
export function turnsFromTimelineSteps(steps: TimelineStep[]): ExportedTurn[] {
  const turns: ExportedTurn[] = [];
  let current: ExportedTurn | null = null;

  for (const step of steps) {
    if (step.type === "input") {
      if (current) turns.push(current);
      const prompt = stepContent(step.data) ?? step.title;
      current = { prompt, text: "", toolCalls: [] };
      continue;
    }
    if (!current) continue;
    if (step.type === "tool") {
      const call = toolFromStep(step);
      if (call) current.toolCalls.push(call);
      continue;
    }
    if (step.type === "response") {
      current.text = stepContent(step.data) ?? current.text;
    }
  }
  if (current) turns.push(current);
  return turns;
}

function safeIdentFragment(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "case";
}

/** Suggested download filename for a case export. */
export function stubFilenameForTest(test: TestCaseResult): string {
  return `exported-${safeIdentFragment(test.id)}.llm.ts`;
}

function inferToolName(assertion: AssertionResult): string | null {
  const fromExpected =
    assertion.expected &&
    typeof assertion.expected === "object" &&
    !Array.isArray(assertion.expected) &&
    typeof (assertion.expected as { name?: unknown }).name === "string"
      ? (assertion.expected as { name: string }).name
      : null;
  if (fromExpected) return fromExpected;

  const m = assertion.name.match(
    /(?:^|[.])tool[._]?(?:call[._]?)?([a-zA-Z0-9_-]+)(?:[._]|$)/i,
  );
  if (m?.[1] && m[1].toLowerCase() !== "call") return m[1];

  const called = assertion.name.match(
    /([a-zA-Z0-9_-]+)\.(?:called|not_called)$/i,
  );
  if (called?.[1] && called[1].toLowerCase() !== "tool") return called[1];

  return null;
}

function isNotCallAssertion(assertion: AssertionResult): boolean {
  const n = assertion.name.toLowerCase();
  return n.includes("not_called") || n.includes("not.called") || n.includes("not-called");
}

function isToolAssertion(assertion: AssertionResult): boolean {
  const n = assertion.name.toLowerCase();
  return (
    n.includes("tool") ||
    n.includes(".called") ||
    n.includes("not_called") ||
    Boolean(inferToolName(assertion))
  );
}

function assertionLines(
  assertions: AssertionResult[],
  responseVar: string,
  indent: string,
): string[] {
  const lines: string[] = [];
  for (const a of assertions) {
    const toolName = inferToolName(a);
    if (isToolAssertion(a) && toolName) {
      if (isNotCallAssertion(a)) {
        lines.push(
          `${indent}expect(${responseVar}).not.toCallTool(${tsString(toolName)});`,
        );
      } else {
        lines.push(
          `${indent}expect(${responseVar}).toCallTool(${tsString(toolName)});`,
        );
      }
      continue;
    }
    if (a.criterion && a.criterion.trim()) {
      lines.push(
        `${indent}await expect(${responseVar}).toSatisfy(${tsString(a.criterion.trim())});`,
      );
      continue;
    }
    if (a.name.toLowerCase().startsWith("judge.")) {
      lines.push(
        `${indent}// TODO: refine judge assert exported as ${tsString(a.name)}`,
      );
      lines.push(
        `${indent}await expect(${responseVar}).toSatisfy(${tsString(a.name)});`,
      );
      continue;
    }
    lines.push(
      `${indent}// Timeline assertion ${tsString(a.name)} — add an expect() that matches your app`,
    );
  }
  return lines;
}

function mentionHint(text: string): string | null {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length < 4) return null;
  // Prefer a short distinctive token (order id, dollar amount, keyword).
  const order = cleaned.match(/#?\b\d{3,}\b/);
  if (order) return order[0]!;
  const money = cleaned.match(/\$\d+(?:\.\d+)?/);
  if (money) return money[0]!;
  const word = cleaned.match(/\b[A-Za-z][A-Za-z-]{4,}\b/);
  return word ? word[0]! : null;
}

/**
 * Pure: UI `TestCaseResult` → stub `.llm.ts` source (offline `target.fn` replay).
 * No network / telemetry — string transform only.
 */
export function exportTimelineAsLlmStub(
  test: TestCaseResult,
  options: ExportLlmStubOptions = {},
): string {
  const turns = turnsFromTimelineSteps(test.steps);
  const suiteName =
    options.suiteName?.trim() || `Exported: ${test.suite || "timeline"}`;
  const targetName =
    options.targetName?.trim() || `exported-${safeIdentFragment(test.id)}`;
  const tags = test.tags.filter((t) => t.trim().length > 0);
  const tagsLit =
    tags.length > 0
      ? `, { tags: [${tags.map(tsString).join(", ")}] }`
      : "";

  const header = `/**
 * Exported from PromptRun visual runner timeline.
 * Case: ${test.id} — ${test.title}
 * Status at export: ${test.status}
 *
 * Workflow:
 * 1. Save this file under your suite (e.g. tests/${stubFilenameForTest(test)})
 * 2. Replace the canned \`target.fn\` with your real HTTP / agent / provider target
 * 3. Tighten expects, then run: \`promptrun run --grep ${tsString(test.title)}\`
 *
 * Generated offline — no telemetry.
 */
`;

  if (turns.length === 0) {
    return `${header}import { suite, test, expect, target } from "@promptrun/core";

const exportedStub = target.fn({
  name: ${tsString(targetName)},
  handler: async () => ({
    text: "No input/response steps in the exported timeline — fill this in.",
    toolCalls: [],
  }),
});

suite(${tsString(suiteName)}${tagsLit}, () => {
  test(${tsString(test.title)}, async () => {
    const response = await exportedStub.ask("TODO: user prompt from timeline");
${assertionLines(test.assertions, "response", "    ").join("\n") || '    expect(response).toMention("TODO");'}
  });
});
`;
  }

  const replayLit = tsValue(
    turns.map((t) => ({
      prompt: t.prompt,
      text: t.text,
      toolCalls: t.toolCalls.map((c) => ({
        name: c.name,
        arguments: c.arguments,
      })),
    })),
    "",
  );

  const multi = turns.length > 1;
  let body: string;

  if (!multi) {
    const turn = turns[0]!;
    const hint = mentionHint(turn.text);
    const asserts = [
      ...assertionLines(test.assertions, "response", "    "),
      ...(hint
        ? [`    expect(response).toMention(${tsString(hint)});`]
        : turn.text
          ? [`    expect(response).toContain(${tsString(turn.text.slice(0, 48))});`]
          : []),
    ];
    // Deduplicate accidental double toMention if already covered — keep simple.
    body = `  test(${tsString(test.title)}, async () => {
    const response = await exportedStub.ask(REPLAY[0]!.prompt);
${asserts.join("\n")}
  });`;
  } else {
    const askBlocks = turns
      .map((turn, i) => {
        const varName = `response${i + 1}`;
        const asserts =
          i === turns.length - 1
            ? assertionLines(test.assertions, varName, "    ")
            : (() => {
                const hint = mentionHint(turn.text);
                return hint
                  ? [`    expect(${varName}).toMention(${tsString(hint)});`]
                  : [];
              })();
        return `    const ${varName} = await convo.ask(REPLAY[${i}]!.prompt);
${asserts.join("\n")}`.trimEnd();
      })
      .join("\n\n");
    body = `  test(${tsString(test.title)}, async () => {
    const convo = exportedStub.startConversation();
${askBlocks}
  });`;
  }

  return `${header}import { suite, test, expect, target } from "@promptrun/core";

/** Canned turns reconstructed from the case timeline (edit / replace). */
const REPLAY = ${replayLit} as const;

const exportedStub = target.fn({
  name: ${tsString(targetName)},
  handler: (prompt, options) => {
    const userCount =
      options?.history?.filter((t) => t.role === "user").length ?? 0;
    const turn =
      REPLAY.find((t) => t.prompt === prompt) ??
      REPLAY[Math.min(userCount, REPLAY.length - 1)]!;
    return {
      text: turn.text,
      toolCalls: turn.toolCalls.map((c) => ({
        name: c.name,
        arguments: { ...c.arguments },
      })),
    };
  },
});

suite(${tsString(suiteName)}${tagsLit}, () => {
${body}
});
`;
}

/** Browser helper: download stub source as a `.llm.ts` file. */
export function downloadLlmStub(
  test: TestCaseResult,
  options?: ExportLlmStubOptions,
): { filename: string; source: string } {
  const filename = stubFilenameForTest(test);
  const source = exportTimelineAsLlmStub(test, options);
  if (typeof document !== "undefined") {
    const blob = new Blob([source], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
  return { filename, source };
}
