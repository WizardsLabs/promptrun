import type { AssertionResult } from "../types/run-result.js";
import type { TargetResponse } from "../types/target.js";
import type { RunResult } from "../types/run-result.js";

export type CustomAssertion = (
  response: TargetResponse,
  ...args: unknown[]
) => AssertionResult | Promise<AssertionResult>;

export type ReporterFn = (result: RunResult, outDir: string) => Promise<void> | void;

const assertionRegistry = new Map<string, CustomAssertion>();
const reporterRegistry = new Map<string, ReporterFn>();

export function registerAssertion(name: string, fn: CustomAssertion): void {
  assertionRegistry.set(name, fn);
}

export function getAssertion(name: string): CustomAssertion | undefined {
  return assertionRegistry.get(name);
}

export function listAssertions(): string[] {
  return [...assertionRegistry.keys()];
}

export function registerReporter(name: string, fn: ReporterFn): void {
  reporterRegistry.set(name, fn);
}

export function getReporter(name: string): ReporterFn | undefined {
  return reporterRegistry.get(name);
}

export function listReporters(): string[] {
  return [...reporterRegistry.keys()];
}

export const plugins = {
  registerAssertion,
  getAssertion,
  listAssertions,
  registerReporter,
  getReporter,
  listReporters,
};
