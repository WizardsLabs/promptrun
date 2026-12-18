import { describe, expect, it } from "vitest";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { writeFileSync, readFileSync } from "node:fs";
import { openCommand } from "./open.js";
import { resolveRunnerUiDir } from "./resolve-runner-ui.js";
import { waitForHttpOk } from "./launch-ui.js";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..", "..", "..");
const supportBot = join(repoRoot, "examples", "support-bot");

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
      cwd: supportBot,
      port,
      ui: false,
      openBrowser: false,
      watch: false,
    });

    try {
      const ok = await waitForHttpOk(result.engineHealthUrl, {
        timeoutMs: 5_000,
        intervalMs: 100,
      });
      expect(ok).toBe(true);

      const res = await fetch(result.engineHealthUrl);
      const body = (await res.json()) as {
        ok: boolean;
        service: string;
        watchMode: boolean;
      };
      expect(res.status).toBe(200);
      expect(body.ok).toBe(true);
      expect(body.service).toBe("promptrun-engine");
      expect(body.watchMode).toBe(false);
      expect(result.engineHealthUrl).toBe(`http://127.0.0.1:${port}/health`);
    } finally {
      await result.close();
    }
  });

  it("reloads suites on file change and emits suites:reload over SSE", async () => {
    const port = 18432;
    const result = await openCommand({
      cwd: supportBot,
      port,
      ui: false,
      openBrowser: false,
      watch: true,
    });

    const eventsUrl = `${result.engineUrl}/api/events`;
    const received: Array<{ type?: string; data?: { generation?: number } }> =
      [];

    try {
      const health = await fetch(result.engineHealthUrl);
      const healthBody = (await health.json()) as {
        watchMode: boolean;
        watch: { generation: number };
      };
      expect(healthBody.watchMode).toBe(true);
      expect(result.watchMode).toBe(true);
      const genBefore = healthBody.watch.generation;
      expect(genBefore).toBeGreaterThanOrEqual(1);

      const suitesBefore = (await (
        await fetch(`${result.engineUrl}/api/suites`)
      ).json()) as unknown[];
      expect(Array.isArray(suitesBefore)).toBe(true);
      expect(suitesBefore.length).toBeGreaterThan(0);

      // Subscribe to SSE before editing a suite file
      const ac = new AbortController();
      const ssePromise = (async () => {
        const res = await fetch(eventsUrl, { signal: ac.signal });
        const reader = res.body?.getReader();
        if (!reader) return;
        const decoder = new TextDecoder();
        let buf = "";
        while (received.length < 1) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          for (const block of buf.split("\n\n")) {
            const line = block
              .split("\n")
              .find((l) => l.startsWith("data: "));
            if (!line) continue;
            try {
              const ev = JSON.parse(line.slice(6)) as {
                type?: string;
                data?: { generation?: number };
              };
              if (ev.type === "suites:reload") received.push(ev);
            } catch {
              /* ignore partial */
            }
          }
        }
      })();

      await new Promise((r) => setTimeout(r, 150));

      const target = join(supportBot, "tests", "api-surface.llm.ts");
      const original = readFileSync(target, "utf8");
      // Touch file without changing semantics — append a blank line then restore
      writeFileSync(target, `${original}\n`);
      await new Promise((r) => setTimeout(r, 600));
      writeFileSync(target, original);

      await Promise.race([
        ssePromise,
        new Promise((r) => setTimeout(r, 3_000)),
      ]);
      ac.abort();

      expect(received.length).toBeGreaterThanOrEqual(1);
      expect(received[0]?.type).toBe("suites:reload");

      const watchRes = await fetch(`${result.engineUrl}/api/watch`);
      const watchBody = (await watchRes.json()) as {
        generation: number;
        watchMode: boolean;
        ok: boolean;
      };
      expect(watchBody.watchMode).toBe(true);
      expect(watchBody.ok).toBe(true);
      expect(watchBody.generation).toBeGreaterThan(genBefore);

      const suitesAfter = (await (
        await fetch(`${result.engineUrl}/api/suites`)
      ).json()) as unknown[];
      expect(suitesAfter.length).toBe(suitesBefore.length);
    } finally {
      await result.close();
    }
  }, 20_000);
});
