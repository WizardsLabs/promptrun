import { describe, expect, it } from "vitest";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { openCommand } from "./open.js";
import { resolveRunnerUiDir } from "./resolve-runner-ui.js";
import { waitForHttpOk } from "./launch-ui.js";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..", "..", "..");

describe("resolveRunnerUiDir", () => {
  it("finds packages/runner-ui from the monorepo root", () => {
    const dir = resolveRunnerUiDir(repoRoot);
    expect(dir).toBeTruthy();
    expect(dir?.replace(/\\/g, "/")).toMatch(/packages\/runner-ui$/);
  });
});

describe("openCommand engine", () => {
  it("serves /health for the runner-ui probe", async () => {
    const port = 18431;
    const result = await openCommand({
      cwd: join(repoRoot, "examples", "support-bot"),
      port,
      ui: false,
      openBrowser: false,
    });

    try {
      const ok = await waitForHttpOk(result.engineHealthUrl, {
        timeoutMs: 5_000,
        intervalMs: 100,
      });
      expect(ok).toBe(true);

      const res = await fetch(result.engineHealthUrl);
      const body = (await res.json()) as { ok: boolean; service: string };
      expect(res.status).toBe(200);
      expect(body.ok).toBe(true);
      expect(body.service).toBe("promptrun-engine");
      expect(result.engineHealthUrl).toBe(`http://127.0.0.1:${port}/health`);
    } finally {
      await result.close();
    }
  });
});
