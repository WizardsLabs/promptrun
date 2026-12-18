import {
  tryAdaptEngineRun,
  type EngineRunResult,
  type EngineTimelineEvent,
} from "./adapt-engine-run";
import { DEMO_RUNS, getDemoRun } from "./mock-data";
import type { EngineHealth, RunResult } from "./types";

export type { EngineTimelineEvent };

export function getEngineUrl(): string {
  return (
    process.env.PROMPTRUN_ENGINE_URL?.replace(/\/$/, "") ||
    "http://127.0.0.1:4318"
  );
}

export function forceDemo(): boolean {
  return (
    process.env.NEXT_PUBLIC_DEMO === "1" ||
    process.env.PROMPTRUN_DEMO === "1"
  );
}

async function fetchEngine<T>(
  path: string,
  init?: RequestInit & { timeoutMs?: number },
): Promise<T> {
  const { timeoutMs = 1500, ...rest } = init ?? {};
  const url = `${getEngineUrl()}${path}`;
  const res = await fetch(url, {
    ...rest,
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      Accept: "application/json",
      ...(rest.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Engine ${res.status} for ${path}${text ? `: ${text.slice(0, 200)}` : ""}`,
    );
  }
  return (await res.json()) as T;
}

export async function probeEngine(): Promise<EngineHealth> {
  const engineUrl = getEngineUrl();
  if (forceDemo()) {
    return {
      ok: true,
      demo: true,
      engineUrl,
      message: "Demo mode forced (NEXT_PUBLIC_DEMO=1)",
    };
  }
  try {
    const body = await fetchEngine<{
      ok?: boolean;
      watchMode?: boolean;
      watch?: EngineHealth["watch"];
    }>("/health");
    return {
      ok: true,
      demo: false,
      engineUrl,
      message: body.watchMode
        ? "Connected to PromptRun engine (watch on)"
        : "Connected to PromptRun engine",
      watchMode: Boolean(body.watchMode),
      watch: body.watch,
    };
  } catch {
    return {
      ok: false,
      demo: true,
      engineUrl,
      message: "Engine unreachable — serving demo run data",
      watchMode: false,
    };
  }
}

export async function fetchLatestRun(): Promise<{
  run: RunResult;
  demo: boolean;
  health: EngineHealth;
}> {
  const health = await probeEngine();
  if (health.demo) {
    return { run: getDemoRun("run_demo_a"), demo: true, health };
  }
  try {
    const raw = await fetchEngine<EngineRunResult | RunResult | { error?: string }>(
      "/api/runs/latest",
    );
    const run = tryAdaptEngineRun(raw);
    if (!run) {
      return {
        run: getDemoRun("run_demo_a"),
        demo: true,
        health: {
          ...health,
          demo: true,
          ok: false,
          message: "No runs yet — demo fallback (run a suite or rerun a case)",
        },
      };
    }
    return {
      run: {
        ...run,
        watchMode: run.watchMode ?? health.watchMode,
      },
      demo: false,
      health,
    };
  } catch {
    return {
      run: getDemoRun("run_demo_a"),
      demo: true,
      health: {
        ...health,
        demo: true,
        ok: false,
        message: "Engine reachable but latest run failed — demo fallback",
      },
    };
  }
}

export async function fetchRun(id: string): Promise<{
  run: RunResult;
  demo: boolean;
}> {
  if (forceDemo()) {
    return { run: getDemoRun(id), demo: true };
  }
  try {
    const raw = await fetchEngine<EngineRunResult | RunResult>(
      `/api/runs/${encodeURIComponent(id)}`,
    );
    const run = tryAdaptEngineRun(raw);
    if (!run) return { run: getDemoRun(id), demo: true };
    return { run, demo: false };
  } catch {
    return { run: getDemoRun(id), demo: true };
  }
}

export async function listRuns(): Promise<{
  runs: RunResult[];
  demo: boolean;
}> {
  if (forceDemo()) {
    return { runs: DEMO_RUNS, demo: true };
  }
  try {
    const data = await fetchEngine<{ runs: Array<EngineRunResult | RunResult> }>(
      "/api/runs",
    );
    const runs = (data.runs ?? [])
      .map((r) => tryAdaptEngineRun(r))
      .filter((r): r is RunResult => r !== null);
    if (runs.length === 0) return { runs: DEMO_RUNS, demo: true };
    return { runs, demo: false };
  } catch {
    return { runs: DEMO_RUNS, demo: true };
  }
}

/**
 * POST a single-case (or full) run to the engine.
 * Intended for server-side Next route handlers (same-machine proxy).
 */
export async function postEngineRun(
  testId?: string,
): Promise<{ run: RunResult; raw: unknown }> {
  const path = testId
    ? `/api/run/${encodeURIComponent(testId)}`
    : "/api/run";
  const raw = await fetchEngine<unknown>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
    timeoutMs: 300_000,
  });
  const run = tryAdaptEngineRun(raw);
  if (!run) {
    throw new Error("Engine returned an unreadable RunResult");
  }
  return { run, raw };
}

/** Open a ReadableStream to the engine SSE timeline. */
export async function openEngineEventStream(): Promise<Response> {
  const url = `${getEngineUrl()}/api/events`;
  const res = await fetch(url, {
    headers: { Accept: "text/event-stream" },
    cache: "no-store",
  });
  if (!res.ok || !res.body) {
    throw new Error(`Engine SSE ${res.status}`);
  }
  return new Response(res.body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

/** Block cross-site state-changing requests when Sec-Fetch-Site is present. */
export function assertSameOriginMutation(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return Response.json(
      { error: "Cross-site mutation refused" },
      { status: 403 },
    );
  }
  return null;
}
