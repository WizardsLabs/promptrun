import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { readCache, setActiveCache, writeCache } from "./cache.js";
import { judge } from "../judge/index.js";
import { runWithTestContext, recordAssertion, getCurrentContext } from "./context.js";
import type { TestContext } from "./context.js";

function ctx(title: string): TestContext {
  return {
    suite: "s",
    title,
    testId: title,
    tags: [],
    assertions: [],
    judgeConfig: { provider: "mock" },
    judgeCostUsd: 0,
    timeline: [],
    steps: [],
  };
}

describe("request cache", () => {
  let dir = "";
  afterEach(() => {
    setActiveCache(null);
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it("returns a stored judge result on the second call", async () => {
    dir = mkdtempSync(join(tmpdir(), "promptrun-cache-"));
    setActiveCache({ dir }, dir);
    const first = await judge("Refunds within 30 days.", "Mentions refunds", {
      provider: "mock",
    });
    const files = readdirSync(dir);
    expect(files.length).toBeGreaterThan(0);
    const second = await judge("Refunds within 30 days.", "Mentions refunds", {
      provider: "mock",
    });
    expect(second.score).toBe(first.score);
    expect(readCache("judge", { missing: true })).toBeUndefined();
    writeCache("judge", { manual: true }, { ok: true });
    expect(readCache("judge", { manual: true })).toEqual({ ok: true });
  });
});

describe("concurrent test context", () => {
  it("keeps assertions on the context that recorded them", async () => {
    const left = ctx("left");
    const right = ctx("right");
    await Promise.all([
      runWithTestContext(left, async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        recordAssertion({ name: "left", passed: true });
        expect(getCurrentContext()?.title).toBe("left");
      }),
      runWithTestContext(right, async () => {
        recordAssertion({ name: "right", passed: true });
        expect(getCurrentContext()?.title).toBe("right");
      }),
    ]);
    expect(left.assertions.map((item) => item.name)).toEqual(["left"]);
    expect(right.assertions.map((item) => item.name)).toEqual(["right"]);
  });
});
