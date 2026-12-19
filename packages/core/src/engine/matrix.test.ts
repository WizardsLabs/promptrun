import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { defineConfig } from "../config/define-config.js";
import { target } from "../targets/index.js";
import {
  matrixTarget,
  runMatrix,
  setActiveMatrixTarget,
} from "./matrix.js";

describe("matrix", () => {
  const dirs: string[] = [];

  afterEach(() => {
    setActiveMatrixTarget(null);
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
    dirs.length = 0;
  });

  it("throws when matrixTarget() is used outside a matrix run", async () => {
    const bot = matrixTarget();
    await expect(bot.ask("hi")).rejects.toThrow(/--matrix/);
  });

  it("matrixTarget forwards to the active cell", async () => {
    const bot = matrixTarget();
    setActiveMatrixTarget(
      target.fn({
        name: "alpha",
        handler: () => "Refunds within 30 days.",
      }),
    );
    const res = await bot.ask("Can I return this?");
    expect(res.text).toContain("Refunds");
    expect(bot.name).toBe("alpha");
  });

  it("runMatrix writes one result per target and matrix.json", async () => {
    const cwd = mkdtempSync(join(tmpdir(), "promptrun-matrix-"));
    dirs.push(cwd);
    const testsDir = join(cwd, "tests");
    mkdirSync(testsDir);
    const dist = (await import(
      pathToFileURL(join(process.cwd(), "dist/index.js")).href
    )) as typeof import("../index.js");
    const coreUrl = pathToFileURL(join(process.cwd(), "dist/index.js")).href;
    writeFileSync(
      join(testsDir, "refund.llm.js"),
      `
import { suite, test, expect, matrixTarget } from ${JSON.stringify(coreUrl)};
const bot = matrixTarget();
suite("matrix suite", () => {
  test("mentions refund", async () => {
    const res = await bot.ask("Can I return this?");
    expect(res).toContain("refund");
  });
});
`,
    );

    const config = defineConfig({
      testDir: "tests",
      resultsDir: ".promptrun/results",
      judge: { provider: "mock" },
      matrix: {
        targets: [
          {
            name: "alpha",
            target: target.fn({
              name: "alpha",
              handler: () => "refund approved",
            }),
          },
          {
            name: "beta",
            target: target.fn({
              name: "beta",
              handler: () => "refund approved",
            }),
          },
        ],
      },
    });

    const matrix = await dist.runMatrix({ cwd, config });
    expect(matrix.targets).toEqual(["alpha", "beta"]);
    expect(matrix.cells).toHaveLength(2);
    expect(matrix.status).toBe("passed");
    const saved = JSON.parse(
      readFileSync(join(cwd, ".promptrun/results/matrix.json"), "utf8"),
    ) as { cells: Array<{ cases: Array<{ status: string }> }> };
    expect(saved.cells[0]?.cases[0]?.status).toBe("passed");
    expect(
      readFileSync(join(cwd, ".promptrun/results/matrix-alpha.json"), "utf8"),
    ).toContain("matrix suite");
  });

  it("fails the matrix when a target misses the assertion", async () => {
    const cwd = mkdtempSync(join(tmpdir(), "promptrun-matrix-fail-"));
    dirs.push(cwd);
    const testsDir = join(cwd, "tests");
    mkdirSync(testsDir);
    const dist = (await import(
      pathToFileURL(join(process.cwd(), "dist/index.js")).href
    )) as typeof import("../index.js");
    const coreUrl = pathToFileURL(join(process.cwd(), "dist/index.js")).href;
    writeFileSync(
      join(testsDir, "refund.llm.js"),
      `
import { suite, test, expect, matrixTarget } from ${JSON.stringify(coreUrl)};
const bot = matrixTarget();
suite("matrix suite", () => {
  test("mentions refund", async () => {
    const res = await bot.ask("Can I return this?");
    expect(res).toContain("refund");
  });
});
`,
    );

    const matrix = await dist.runMatrix({
      cwd,
      config: defineConfig({
        testDir: "tests",
        judge: { provider: "mock" },
        matrix: {
          targets: [
            {
              name: "ok",
              target: target.fn({ name: "ok", handler: () => "refund approved" }),
            },
            {
              name: "miss",
              target: target.fn({ name: "miss", handler: () => "shipping only" }),
            },
          ],
        },
      }),
    });

    expect(matrix.status).toBe("failed");
    expect(matrix.cells.find((c) => c.target === "miss")?.failed).toBe(1);
  });
});
