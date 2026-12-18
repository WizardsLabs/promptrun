import { adaptEngineRun, type EngineRunResult } from "./adapt-engine-run";
import { DEMO_RUNS, getDemoRun } from "./mock-data";
import type { EngineHealth, RunResult } from "./types";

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

async function fetchEngine<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${getEngineUrl()}${path}`;
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(1500),
    headers: {
      Accept: "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Engine ${res.status} for ${path}`);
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
    const raw = await fetchEngine<EngineRunResult | RunResult>("/api/runs/latest");
    const run = adaptEngineRun(raw);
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
    return { run: adaptEngineRun(raw), demo: false };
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
    return { runs: data.runs.map(adaptEngineRun), demo: false };
  } catch {
    return { runs: DEMO_RUNS, demo: true };
  }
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
