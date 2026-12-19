import type {
  AskImage,
  AssertionResult,
  TimelineEvent,
  ToolCall,
} from "../types/run-result.js";
import type { JudgeConfig } from "../types/config.js";
import { AsyncLocalStorage } from "node:async_hooks";
import type { AskOptions } from "../types/target.js";

export interface TestContext {
  suite: string;
  title: string;
  testId: string;
  tags: string[];
  assertions: AssertionResult[];
  judgeConfig: JudgeConfig;
  judgeCostUsd: number;
  timeline: TimelineEvent[];
  steps: string[];
}

const storage = new AsyncLocalStorage<TestContext | null>();
let fallback: TestContext | null = null;

export function getCurrentContext(): TestContext | null {
  return storage.getStore() ?? fallback;
}

export function setCurrentContext(ctx: TestContext | null): void {
  fallback = ctx;
}

/** Run `fn` with an isolated test context so concurrent tests do not share assertions. */
export function runWithTestContext<T>(
  ctx: TestContext,
  fn: () => Promise<T>,
): Promise<T> {
  return storage.run(ctx, fn);
}

export function recordAssertion(result: AssertionResult): void {
  const current = getCurrentContext();
  if (current) {
    current.assertions.push(result);
    current.timeline.push({
      ts: Date.now(),
      type: "assert",
      suite: current.suite,
      testId: current.testId,
      testTitle: current.title,
      message: result.name,
      data: result,
    });
  }
}

export function recordStep(name: string): void {
  const current = getCurrentContext();
  if (current) {
    current.steps.push(name);
    current.timeline.push({
      ts: Date.now(),
      type: "step",
      suite: current.suite,
      testId: current.testId,
      testTitle: current.title,
      message: name,
    });
  }
}

/** Summarize images for timeline (never dump full base64). */
export function summarizeAskImages(images: AskImage[]): Array<{
  kind: "url" | "base64" | "empty";
  url?: string;
  mimeType?: string;
  byteLength?: number;
}> {
  return images.map((img) => {
    if (img.url) {
      return { kind: "url" as const, url: img.url };
    }
    if (img.base64) {
      const raw = img.base64.includes(",")
        ? img.base64.slice(img.base64.indexOf(",") + 1)
        : img.base64;
      return {
        kind: "base64" as const,
        mimeType: img.mimeType ?? "image/png",
        byteLength: Math.floor((raw.length * 3) / 4),
      };
    }
    return { kind: "empty" as const };
  });
}

/**
 * Record a multimodal ask on the active test timeline.
 * No-op outside a running test or when `images` is empty/absent.
 */
export function recordAsk(prompt: string, options?: AskOptions): void {
  const current = getCurrentContext();
  if (!current || !options?.images?.length) return;
  current.timeline.push({
    ts: Date.now(),
    type: "ask",
    suite: current.suite,
    testId: current.testId,
    testTitle: current.title,
    message: prompt.slice(0, 200),
    data: {
      images: summarizeAskImages(options.images),
    },
  });
}

/** Record a tool call (name + arguments) on the active test timeline. */
export function recordToolCall(call: ToolCall): void {
  const current = getCurrentContext();
  if (!current) return;
  current.timeline.push({
    ts: Date.now(),
    type: "tool:call",
    suite: current.suite,
    testId: current.testId,
    testTitle: current.title,
    message: call.name,
    data: {
      id: call.id,
      name: call.name,
      arguments: call.arguments ?? {},
    },
  });
}

/** Record a tool result on the active test timeline. */
export function recordToolResult(call: ToolCall): void {
  const current = getCurrentContext();
  if (!current) return;
  current.timeline.push({
    ts: Date.now(),
    type: "tool:result",
    suite: current.suite,
    testId: current.testId,
    testTitle: current.title,
    message: call.name,
    data: {
      id: call.id,
      name: call.name,
      arguments: call.arguments ?? {},
      result: call.result,
    },
  });
}

/**
 * Record tool calls (and results when present) as first-class timeline events.
 * Used by fn / provider paths that do not go through `applyToolResults`.
 */
export function recordToolEvents(calls: ToolCall[]): void {
  for (const call of calls) {
    recordToolCall(call);
    if (call.result !== undefined) {
      recordToolResult(call);
    }
  }
}
