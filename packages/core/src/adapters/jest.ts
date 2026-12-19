/**
 * Jest adapter. Uses the global `test` Jest installs.
 * `expect` is PromptRun's assertion API.
 */
import { expect } from "../assert/expect.js";
import { target } from "../targets/index.js";
import { runAdapterCase, writeAdapterRunResult } from "./session.js";

export { expect, target };
export { writeAdapterRunResult } from "./session.js";

type JestTest = (title: string, fn: () => Promise<void> | void) => void;

function jestTest(): JestTest {
  const candidate = (globalThis as { test?: JestTest }).test;
  if (typeof candidate !== "function") {
    throw new Error("Jest global test() is not available");
  }
  return candidate;
}

export function test(
  title: string,
  fn: () => void | Promise<void>,
): void {
  jestTest()(title, async () => {
    await runAdapterCase(title, fn, "jest");
  });
}

const jestGlobal = globalThis as {
  afterAll?: (fn: () => void) => void;
};
jestGlobal.afterAll?.(() => {
  if (process.env.PROMPTRUN_ADAPTER_RESULTS === "0") return;
  writeAdapterRunResult();
});
