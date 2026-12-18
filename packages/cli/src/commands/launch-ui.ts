import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { resolveRunnerUiDir } from "./resolve-runner-ui.js";

export const DEFAULT_UI_PORT = 4317;

export interface LaunchUiOptions {
  cwd?: string;
  enginePort: number;
  uiPort?: number;
  openBrowser?: boolean;
}

export interface LaunchedUi {
  uiDir: string;
  uiUrl: string;
  healthUrl: string;
  child: ChildProcess;
}

function findNextBin(uiDir: string): string | null {
  const candidates = [
    join(uiDir, "node_modules", "next", "dist", "bin", "next"),
    join(uiDir, "node_modules", ".bin", "next"),
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

function preferProductionStart(uiDir: string): boolean {
  return existsSync(join(uiDir, ".next", "BUILD_ID"));
}

export async function waitForHttpOk(
  url: string,
  opts: { timeoutMs?: number; intervalMs?: number } = {},
): Promise<boolean> {
  const timeoutMs = opts.timeoutMs ?? 90_000;
  const intervalMs = opts.intervalMs ?? 400;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (res.ok) return true;
    } catch {
      // keep polling
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return false;
}

/** Open a URL in the default browser (best-effort; never throws). */
export function openBrowser(url: string): void {
  try {
    const platform = process.platform;
    let cmd: string;
    let args: string[];
    if (platform === "darwin") {
      cmd = "open";
      args = [url];
    } else if (platform === "win32") {
      cmd = "cmd";
      args = ["/c", "start", "", url];
    } else {
      cmd = "xdg-open";
      args = [url];
    }
    const child = spawn(cmd, args, {
      stdio: "ignore",
      detached: true,
    });
    child.unref();
  } catch {
    // ignore — user can copy the printed URL
  }
}

/**
 * Spawn `@promptrun/runner-ui` (Next.js) pointed at the local engine.
 * Returns null when the package cannot be resolved.
 */
export function launchRunnerUi(opts: LaunchUiOptions): LaunchedUi | null {
  const cwd = opts.cwd ?? process.cwd();
  const uiPort = opts.uiPort ?? DEFAULT_UI_PORT;
  const uiDir = resolveRunnerUiDir(cwd);
  if (!uiDir) return null;

  const nextBin = findNextBin(uiDir);
  const serveScript = join(uiDir, "scripts", "serve.mjs");
  const uiUrl = `http://127.0.0.1:${uiPort}`;
  const healthUrl = `${uiUrl}/api/health`;
  const engineUrl = `http://127.0.0.1:${opts.enginePort}`;

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PROMPTRUN_ENGINE_URL: engineUrl,
    PORT: String(uiPort),
    HOSTNAME: "127.0.0.1",
    // PromptRun: no silent egress / analytics from the visual runner child
    NEXT_TELEMETRY_DISABLED: "1",
  };

  let child: ChildProcess;
  if (existsSync(serveScript)) {
    child = spawn(process.execPath, [serveScript, "--port", String(uiPort)], {
      cwd: uiDir,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } else if (nextBin) {
    const mode = preferProductionStart(uiDir) ? "start" : "dev";
    child = spawn(
      process.execPath,
      [nextBin, mode, "-H", "127.0.0.1", "-p", String(uiPort)],
      {
        cwd: uiDir,
        env,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
  } else {
    return null;
  }

  child.stdout?.on("data", (chunk: Buffer) => {
    const text = chunk.toString("utf8").trimEnd();
    if (text) console.log(`[runner-ui] ${text}`);
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    const text = chunk.toString("utf8").trimEnd();
    if (text) console.error(`[runner-ui] ${text}`);
  });

  return { uiDir, uiUrl, healthUrl, child };
}

export function manualUiHint(enginePort: number, uiPort: number): string {
  return [
    "Runner UI package not found next to the CLI.",
    "Start it from the PromptRun monorepo:",
    `  PROMPTRUN_ENGINE_URL=http://127.0.0.1:${enginePort} pnpm --filter @promptrun/runner-ui dev`,
    `  # UI: http://127.0.0.1:${uiPort}  ·  health: http://127.0.0.1:${uiPort}/api/health`,
  ].join("\n");
}
