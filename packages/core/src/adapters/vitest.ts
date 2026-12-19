/**
 * Vitest adapter. `expect` is PromptRun's assertion API, not Vitest's.
 * Import Vitest's `expect` as `vitestExpect` when you need both.
 */
import { afterAll, test as vitestTest } from "vitest";
import { expect } from "../assert/expect.js";
import { target } from "../targets/index.js";
import { runAdapterCase, writeAdapterRunResult } from "./session.js";

export { expect, target };
export { writeAdapterRunResult } from "./session.js";

export function test(
  title: string,
  fn: () => void | Promise<void>,
): void {
  vitestTest(title, async () => {
    await runAdapterCase(title, fn, "vitest");
  });
}

afterAll(() => {
  if (process.env.PROMPTRUN_ADAPTER_RESULTS === "0") return;
  writeAdapterRunResult();
});
