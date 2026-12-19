import { describe, expect, it } from "vitest";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { initCommand, resolveTemplatesDir } from "./init.js";

const here = dirname(fileURLToPath(import.meta.url));
const cliRoot = join(here, "..", "..");
const corePkg = join(cliRoot, "..", "core");
const reportersPkg = join(cliRoot, "..", "reporters");
const cliBin = join(cliRoot, "bin", "promptrun.mjs");

/** Alphabetical — matches `readdirSync(...).sort()` in init. */
const SKELETONS = [
  "tests/agent.llm.ts",
  "tests/rag.llm.ts",
  "tests/smoke.llm.ts",
] as const;

/** Keep sandboxes under the CLI package so Node walks up to workspace deps/tsx. */
function makeSandbox(prefix: string): string {
  return mkdtempSync(join(cliRoot, prefix));
}

/** Temp project needs workspace packages resolvable for `promptrun run`. */
function linkWorkspaceDeps(cwd: string): void {
  const scope = join(cwd, "node_modules", "@promptrun");
  mkdirSync(scope, { recursive: true });
  symlinkSync(corePkg, join(scope, "core"));
  symlinkSync(reportersPkg, join(scope, "reporters"));
}

function runCli(cwd: string, args: string[]): {
  status: number | null;
  stdout: string;
  stderr: string;
} {
  const result = spawnSync(process.execPath, [cliBin, ...args], {
    cwd,
    encoding: "utf8",
  });
  return {
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

describe("resolveTemplatesDir", () => {
  it("finds packaged templates/ with config + skeletons", () => {
    const dir = resolveTemplatesDir();
    expect(existsSync(join(dir, "promptrun.config.ts"))).toBe(true);
    for (const rel of SKELETONS) {
      expect(existsSync(join(dir, rel))).toBe(true);
    }
  });
});

describe("initCommand", () => {
  it("scaffolds config + smoke/rag/agent skeletons from templates/", async () => {
    const cwd = makeSandbox(".tmp-init-");
    try {
      const result = await initCommand(cwd);

      expect(result.created).toEqual([
        "promptrun.config.ts",
        ".env.example",
        ...SKELETONS,
      ]);
      expect(result.skipped).toEqual([]);

      const config = readFileSync(join(cwd, "promptrun.config.ts"), "utf8");
      expect(config).toContain("defineConfig");
      expect(config).toContain('provider: "mock"');

      const smoke = readFileSync(join(cwd, "tests/smoke.llm.ts"), "utf8");
      expect(smoke).toContain('tags: ["smoke"]');
      expect(smoke).toContain("target.http");

      const rag = readFileSync(join(cwd, "tests/rag.llm.ts"), "utf8");
      expect(rag).toContain('tags: ["rag"]');
      expect(rag).toContain("toHaveContextOverlap");

      const agent = readFileSync(join(cwd, "tests/agent.llm.ts"), "utf8");
      expect(agent).toContain('tags: ["agent"]');
      expect(agent).toContain("mockTools");
      expect(agent).toContain("toFollowToolOrder");

      // Packaged templates match what was written
      const templatesDir = resolveTemplatesDir();
      const envExample = readFileSync(join(cwd, ".env.example"), "utf8");
      expect(envExample).toContain("PROMPTRUN_CLOUD_TOKEN");
      expect(envExample).toContain("PROMPTRUN_CLOUD_URL");

      for (const rel of ["promptrun.config.ts", ".env.example", ...SKELETONS]) {
        expect(readFileSync(join(cwd, rel), "utf8")).toBe(
          readFileSync(join(templatesDir, rel), "utf8"),
        );
      }
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("is idempotent and leaves existing files untouched", async () => {
    const cwd = makeSandbox(".tmp-init-idem-");
    try {
      await initCommand(cwd);
      const marker = "// keep-me\n";
      writeFileSync(join(cwd, "tests/smoke.llm.ts"), marker);

      const second = await initCommand(cwd);
      expect(second.created).toEqual([]);
      expect(second.skipped).toEqual([
        "promptrun.config.ts",
        ".env.example",
        ...SKELETONS,
      ]);
      expect(readFileSync(join(cwd, "tests/smoke.llm.ts"), "utf8")).toBe(
        marker,
      );
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("init skeletons are runnable offline (CI path)", async () => {
    const cwd = makeSandbox(".tmp-init-run-");
    try {
      await initCommand(cwd);
      linkWorkspaceDeps(cwd);

      const all = runCli(cwd, ["run", "--reporters", "json"]);
      expect(all.stderr).toBe("");
      expect(all.status).toBe(0);
      expect(all.stdout).toMatch(/3 passed/);

      const smoke = runCli(cwd, ["run", "--tag", "smoke", "--reporters", "json"]);
      expect(smoke.status).toBe(0);
      expect(smoke.stdout).toMatch(/tags filter: smoke/);
      expect(smoke.stdout).toMatch(/1 passed/);

      const rag = runCli(cwd, ["run", "--tag", "rag", "--reporters", "json"]);
      expect(rag.status).toBe(0);
      expect(rag.stdout).toMatch(/1 passed/);

      const agent = runCli(cwd, [
        "run",
        "--tag",
        "agent",
        "--reporters",
        "json",
      ]);
      expect(agent.status).toBe(0);
      expect(agent.stdout).toMatch(/1 passed/);

      const miss = runCli(cwd, [
        "run",
        "--tag",
        "does-not-exist",
        "--reporters",
        "json",
      ]);
      expect(miss.status).toBe(1);
      expect(miss.stderr).toMatch(/Available tags: agent, rag, smoke/);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });
});
