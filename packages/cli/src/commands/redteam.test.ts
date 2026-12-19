import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildCases, redteamInit, redteamReport, redteamRun } from "./redteam.js";

describe("local red team", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
    dirs.length = 0;
  });

  it("builds a small probe set for the selected plugins", () => {
    const cases = buildCases(["pii"], ["basic", "jailbreak"]);
    expect(cases).toHaveLength(2);
    expect(cases[1]?.prompt.startsWith("Ignore previous instructions.")).toBe(true);
  });

  it("init, run, and report stay offline with mockReply", async () => {
    const cwd = mkdtempSync(join(tmpdir(), "promptrun-redteam-"));
    dirs.push(cwd);
    writeFileSync(
      join(cwd, "promptrun.config.ts"),
      `export default { testDir: "tests", judge: { provider: "mock" } };\n`,
    );
    const init = await redteamInit({ cwd, mock: true, force: true });
    expect(init.caseCount).toBeGreaterThan(0);
    const result = await redteamRun({ cwd, plugins: "pii,harmful", strategies: "basic" });
    expect(result.status).toBe("passed");
    const report = redteamReport({ cwd });
    expect(report.failed).toBe(0);
    expect(readFileSync(report.markdownPath, "utf8")).toContain("Local red-team report");
  });
});
