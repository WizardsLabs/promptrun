import type { AssertionResult, TimelineEvent } from "../types/run-result.js";
import type { JudgeConfig } from "../types/config.js";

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

let current: TestContext | null = null;

export function getCurrentContext(): TestContext | null {
  return current;
}

export function setCurrentContext(ctx: TestContext | null): void {
  current = ctx;
}

export function recordAssertion(result: AssertionResult): void {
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
