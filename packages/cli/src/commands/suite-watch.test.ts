import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { isWatchRelevantPath, startSuiteWatch } from "./suite-watch.js";

describe("isWatchRelevantPath", () => {
  it("matches suite files and config", () => {
    expect(isWatchRelevantPath("tests/foo.llm.ts")).toBe(true);
    expect(isWatchRelevantPath("nested/bar.llm.js")).toBe(true);
    expect(isWatchRelevantPath("promptrun.config.ts")).toBe(true);
    expect(isWatchRelevantPath("README.md")).toBe(false);
    expect(isWatchRelevantPath("tests/helper.ts")).toBe(false);
  });
});

describe("startSuiteWatch", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "promptrun-watch-"));
    mkdirSync(join(dir, "tests"), { recursive: true });
    writeFileSync(
      join(dir, "tests", "smoke.llm.ts"),
      `import { suite, test } from "@promptrun/core";
suite("Smoke", () => { test("x", async () => {}); });
`,
    );
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("fires onChange when a suite file is written", async () => {
    const events: string[] = [];
    const watcher = startSuiteWatch({
      cwd: dir,
      testDir: "tests",
      debounceMs: 50,
      onChange: (info) => {
        events.push(info.path);
      },
    });

    expect(watcher.roots.length).toBeGreaterThan(0);

    await new Promise((r) => setTimeout(r, 80));
    writeFileSync(
      join(dir, "tests", "smoke.llm.ts"),
      `import { suite, test } from "@promptrun/core";
suite("Smoke", () => { test("y", async () => {}); });
`,
    );

    await new Promise((r) => setTimeout(r, 400));
    watcher.close();

    expect(events.length).toBeGreaterThanOrEqual(1);
  });
});
