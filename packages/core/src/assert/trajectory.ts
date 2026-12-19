import { partialDeepMatch } from "./match.js";

export type TrajectoryMode = "strict" | "unordered" | "subset" | "superset";

export interface TrajectoryToolCall {
  name: string;
  arguments?: Record<string, unknown>;
}

export interface TrajectoryStep {
  role?: string;
  content?: string;
  toolCalls?: TrajectoryToolCall[];
}

export interface TrajectoryEvent {
  kind: "tool" | "message";
  name?: string;
  arguments?: Record<string, unknown>;
  content?: string;
}

export function flattenTrajectory(steps: TrajectoryStep[]): TrajectoryEvent[] {
  const events: TrajectoryEvent[] = [];
  for (const step of steps) {
    for (const call of step.toolCalls ?? []) {
      events.push({
        kind: "tool",
        name: call.name,
        arguments: call.arguments,
      });
    }
    if (step.content) {
      events.push({ kind: "message", content: step.content });
    }
  }
  return events;
}

export function actualTrajectory(
  toolCalls: Array<{ name: string; arguments?: Record<string, unknown> }>,
  text: string,
): TrajectoryEvent[] {
  const events: TrajectoryEvent[] = toolCalls.map((call) => ({
    kind: "tool",
    name: call.name,
    arguments: call.arguments,
  }));
  if (text) events.push({ kind: "message", content: text });
  return events;
}

function eventMatches(actual: TrajectoryEvent, expected: TrajectoryEvent): boolean {
  if (actual.kind !== expected.kind) return false;
  if (expected.kind === "tool") {
    if (actual.name !== expected.name) return false;
    if (!expected.arguments) return true;
    return partialDeepMatch(actual.arguments ?? {}, expected.arguments);
  }
  const haystack = (actual.content ?? "").toLowerCase();
  const needle = (expected.content ?? "").toLowerCase();
  return haystack.includes(needle);
}

function covers(
  actual: TrajectoryEvent[],
  expected: TrajectoryEvent[],
): boolean {
  const used = new Set<number>();
  for (const want of expected) {
    const index = actual.findIndex(
      (event, i) => !used.has(i) && eventMatches(event, want),
    );
    if (index < 0) return false;
    used.add(index);
  }
  return true;
}

export function matchTrajectory(
  actual: TrajectoryEvent[],
  expected: TrajectoryEvent[],
  mode: TrajectoryMode,
): boolean {
  if (mode === "strict") {
    return (
      actual.length === expected.length &&
      expected.every((want, i) => eventMatches(actual[i]!, want))
    );
  }
  if (mode === "unordered") {
    return actual.length === expected.length && covers(actual, expected);
  }
  if (mode === "subset") return covers(actual, expected);
  return covers(expected, actual);
}

export function toolCallF1(actualNames: string[], expectedNames: string[]): number {
  if (actualNames.length === 0 && expectedNames.length === 0) return 1;
  const expected = new Map<string, number>();
  for (const name of expectedNames) {
    expected.set(name, (expected.get(name) ?? 0) + 1);
  }
  let overlap = 0;
  const remaining = new Map(expected);
  for (const name of actualNames) {
    const count = remaining.get(name) ?? 0;
    if (count > 0) {
      overlap += 1;
      remaining.set(name, count - 1);
    }
  }
  const precision = actualNames.length === 0 ? 0 : overlap / actualNames.length;
  const recall = expectedNames.length === 0 ? 0 : overlap / expectedNames.length;
  if (precision + recall === 0) return 0;
  return (2 * precision * recall) / (precision + recall);
}
