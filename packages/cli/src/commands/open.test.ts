import { describe, expect, it } from "vitest";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { writeFileSync, readFileSync } from "node:fs";
import { openCommand } from "./open.js";
import { resolveRunnerUiDir } from "./resolve-runner-ui.js";
import { waitForHttpOk } from "./launch-ui.js";
import { stableTestId } from "@promptrun/core";
import { request as httpRequest } from "node:http";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..", "..", "..");
const supportBot = join(repoRoot, "examples", "support-bot");

/** SSE via node:http so undici fetch POST is not blocked by a held connection. */
function collectSseEvents(
  engineUrl: string,
  minEvents: number,
  timeoutMs = 15_000,
): Promise<Array<{ type?: string; testId?: string; message?: string }>> {
  const url = new URL("/api/events", engineUrl);
  const events: Array<{ type?: string; testId?: string; message?: string }> = [];

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      req.destroy();
      reject(new Error(`SSE timeout after ${events.length} events`));
    }, timeoutMs);

    const req = httpRequest(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname,
        method: "GET",
        headers: { Accept: "text/event-stream" },
      },
      (res) => {
        if (res.statusCode !== 200) {
          clearTimeout(timer);
          reject(new Error(`SSE status ${res.statusCode}`));
          return;
        }
        let buffer = "";
        res.on("data", (chunk: Buffer) => {
          buffer += chunk.toString("utf8");
          const parts = buffer.split("\n\n");
          buffer = parts.pop() ?? "";
          for (const block of parts) {
            const line = block.split("\n").find((l) => l.startsWith("data: "));
            if (!line) continue;
            try {
              events.push(JSON.parse(line.slice(6)) as (typeof events)[number]);
            } catch {
              /* ignore */
            }
          }
          if (events.length >= minEvents) {
            clearTimeout(timer);
            req.destroy();
            resolve(events);
          }
        });
        res.on("error", (err) => {
          clearTimeout(timer);
          reject(err);
        });
      },
    );
    req.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    req.end();
  });
}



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

  it("streams SSE and reruns a single case via POST /api/run/:testId", async () => {
    const port = 18433;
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

      // Prefer a known support-bot case id — avoid GET /api/suites first under Vitest,
      // where a second loadTestFiles() can see an empty registry (query-bust ignored).
      const testId = stableTestId(
        "Support agent tools",
        "fn target captures tool calls",
      );

      const ssePromise = collectSseEvents(result.engineUrl, 3);
      await new Promise((r) => setTimeout(r, 100));

      const runRes = await fetch(
        `${result.engineUrl}/api/run/${encodeURIComponent(testId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        },
      );
      expect(runRes.status).toBe(200);
      const runBody = (await runRes.json()) as {
        id: string;
        schemaVersion: string;
        suites: Array<{ tests: Array<{ id: string }> }>;
      };
      expect(runBody.schemaVersion).toBe("1.0.0");
      expect(
        runBody.suites.some((s) => s.tests.some((t) => t.id === testId)),
      ).toBe(true);

      const events = await ssePromise;
      expect(events.length).toBeGreaterThanOrEqual(1);
      expect(
        events.some((e) => e.type === "log" || e.type === "test:start"),
      ).toBe(true);

      const missing = await fetch(
        `${result.engineUrl}/api/run/${encodeURIComponent("no-such-test-id")}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        },
      );
      expect(missing.status).toBe(404);
    } finally {
      await result.close();
    }
  }, 60_000);
});
