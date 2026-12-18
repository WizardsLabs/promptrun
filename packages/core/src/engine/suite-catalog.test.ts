import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createSuiteCatalog, suiteFilesFingerprint } from "./suite-catalog.js";

const here = dirname(fileURLToPath(import.meta.url));
const suiteApi = pathToFileURL(join(here, "../api/suite.ts")).href;
const testApi = pathToFileURL(join(here, "../api/test.ts")).href;

function writeLlm(
  file: string,
  suiteTitle: string,
  testTitle: string,
): void {
  writeFileSync(
    file,
    `import { suite } from ${JSON.stringify(suiteApi)};
import { test } from ${JSON.stringify(testApi)};
suite(${JSON.stringify(suiteTitle)}, () => {
  test(${JSON.stringify(testTitle)}, async () => {});
});
`,
  );
}

describe("suiteFilesFingerprint", () => {
  it("is order-independent", () => {
    expect(suiteFilesFingerprint(["b.llm.ts", "a.llm.ts"])).toBe(
      suiteFilesFingerprint(["a.llm.ts", "b.llm.ts"]),
    );
  });
});

describe("createSuiteCatalog", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "promptrun-catalog-"));
    mkdirSync(join(dir, "tests"), { recursive: true });
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("reloads suites and bumps generation when files change", async () => {
    writeLlm(join(dir, "tests", "one.llm.ts"), "One", "a");

    const catalog = createSuiteCatalog({ cwd: dir, testDir: "tests" });
    const first = await catalog.reload();
    expect(first.ok).toBe(true);
    expect(first.generation).toBe(1);
    expect(first.suites.some((s) => s.title === "One")).toBe(true);
    expect(first.suites.flatMap((s) => s.tests).map((t) => t.title)).toContain(
      "a",
    );

    writeLlm(join(dir, "tests", "two.llm.ts"), "Two", "b");

    const second = await catalog.reload();
    expect(second.ok).toBe(true);
    expect(second.generation).toBe(2);
    expect(second.files.length).toBe(2);
    const titles = second.suites.map((s) => s.title).sort();
    expect(titles).toEqual(["One", "Two"]);
  });

  it("replaces suite contents when an existing file is edited", async () => {
    const file = join(dir, "tests", "edit.llm.ts");
    writeLlm(file, "Edit", "before");

    const catalog = createSuiteCatalog({ cwd: dir, testDir: "tests" });
    const first = await catalog.reload();
    expect(first.suites[0]?.tests.map((t) => t.title)).toEqual(["before"]);

    writeLlm(file, "Edit", "after");

    const second = await catalog.reload();
    expect(second.generation).toBe(2);
    expect(second.suites[0]?.tests.map((t) => t.title)).toEqual(["after"]);
  });
});
