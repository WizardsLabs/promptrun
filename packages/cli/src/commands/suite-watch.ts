import { watch, type FSWatcher, existsSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";

export interface SuiteWatchOptions {
  cwd: string;
  /** Relative test directory (default `tests`). */
  testDir?: string;
  /** Also watch these cwd-relative paths (e.g. config files). */
  extraPaths?: string[];
  /** Debounce window for bursty fs.watch events (ms). Default 200. */
  debounceMs?: number;
  /** Called after debounce when a relevant path changed. */
  onChange: (info: { path: string; events: number }) => void;
}

export interface SuiteWatcher {
  /** Absolute directories/files being watched. */
  roots: string[];
  close: () => void;
}

const SUITE_FILE_RE = /\.llm\.(ts|js)$/i;
const CONFIG_RE = /^promptrun\.config\.(ts|js|mjs)$/i;

/** True when a relative path should trigger a suite reload. */
export function isWatchRelevantPath(relPath: string): boolean {
  const normalized = relPath.replace(/\\/g, "/");
  const base = normalized.split("/").pop() ?? normalized;
  if (CONFIG_RE.test(base)) return true;
  if (SUITE_FILE_RE.test(base)) return true;
  // Directory create/rename under tests/ — reload to rediscover
  if (base.length > 0 && !base.includes(".")) return true;
  return false;
}

/**
 * Watch the test directory (recursive) and optional config files.
 * Uses Node `fs.watch` only — no telemetry, no extra deps.
 */
export function startSuiteWatch(opts: SuiteWatchOptions): SuiteWatcher {
  const cwd = opts.cwd;
  const testDirRel = opts.testDir ?? "tests";
  const absTestDir = join(cwd, testDirRel);
  const debounceMs = opts.debounceMs ?? 200;
  const watchers: FSWatcher[] = [];
  const roots: string[] = [];

  let timer: ReturnType<typeof setTimeout> | null = null;
  let pendingPath = "";
  let eventCount = 0;

  const flush = (): void => {
    timer = null;
    const path = pendingPath;
    const events = eventCount;
    pendingPath = "";
    eventCount = 0;
    if (!path) return;
    opts.onChange({ path, events });
  };

  const schedule = (relPath: string): void => {
    pendingPath = relPath || testDirRel;
    eventCount += 1;
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, debounceMs);
  };

  const attach = (
    target: string,
    recursive: boolean,
    mapFilename: (filename: string | null) => string,
  ): void => {
    if (!existsSync(target)) return;
    try {
      const w = watch(target, { recursive }, (_event, filename) => {
        const name =
          typeof filename === "string" && filename.length > 0
            ? filename
            : null;
        const rel = mapFilename(name);
        if (name && !isWatchRelevantPath(rel) && !recursive) {
          return;
        }
        if (name && recursive && !isWatchRelevantPath(rel)) {
          // Ignore unrelated files under tests/ (helpers, fixtures)
          return;
        }
        schedule(rel);
      });
      w.on("error", () => {
        /* ignore transient watch errors (deleted dirs, etc.) */
      });
      watchers.push(w);
      roots.push(target);
    } catch {
      // Unsupported recursive watch on some platforms
    }
  };

  if (!existsSync(absTestDir)) {
    try {
      mkdirSync(absTestDir, { recursive: true });
    } catch {
      /* ignore */
    }
  }

  attach(absTestDir, true, (filename) =>
    filename ? join(testDirRel, filename) : testDirRel,
  );

  const extras = opts.extraPaths ?? [
    "promptrun.config.ts",
    "promptrun.config.js",
    "promptrun.config.mjs",
  ];
  for (const extra of extras) {
    const full = join(cwd, extra);
    if (existsSync(full)) {
      attach(full, false, () => relative(cwd, full) || extra);
    }
  }

  return {
    roots,
    close: () => {
      if (timer) clearTimeout(timer);
      for (const w of watchers) {
        try {
          w.close();
        } catch {
          /* ignore */
        }
      }
      watchers.length = 0;
    },
  };
}
