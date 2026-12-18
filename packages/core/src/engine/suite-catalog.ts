import { join } from "node:path";
import { discoverTests } from "./discover.js";
import { loadTestFiles } from "./load-tests.js";
import { stableTestId } from "./ids.js";
import type { RegisteredSuite } from "../api/registry.js";

/** Serializable suite tree for the engine API / visual runner. */
export interface SuiteCatalogEntry {
  title: string;
  tags: string[];
  tests: Array<{
    id: string;
    title: string;
    tags: string[];
    suite: string;
  }>;
}

export interface SuiteCatalogSnapshot {
  generation: number;
  reloadedAt: string;
  testDir: string;
  files: string[];
  suites: SuiteCatalogEntry[];
  /** True when the last reload imported files without throwing. */
  ok: boolean;
  error?: string;
}

export interface SuiteCatalog {
  /** Monotonic reload counter (starts at 0 before first load). */
  generation: number;
  getSnapshot(): SuiteCatalogSnapshot;
  /** Rediscover + re-import suite files (cache-busted). */
  reload(): Promise<SuiteCatalogSnapshot>;
}

function toEntries(suites: RegisteredSuite[]): SuiteCatalogEntry[] {
  return suites.map((s) => ({
    title: s.title,
    tags: s.tags,
    tests: s.tests.map((t) => ({
      id: stableTestId(t.suite, t.title, t.eachIndex),
      title: t.title,
      tags: t.tags,
      suite: t.suite,
    })),
  }));
}

/**
 * In-memory catalog of discovered suites for `promptrun open` watch mode.
 * Each `reload()` rediscovers `*.llm.ts` / `*.llm.js` and cache-busts imports
 * so registry mutations (add/rename/remove tests) stick.
 */
export function createSuiteCatalog(opts: {
  cwd: string;
  testDir?: string;
}): SuiteCatalog {
  const cwd = opts.cwd;
  let generation = 0;
  let snapshot: SuiteCatalogSnapshot = {
    generation: 0,
    reloadedAt: new Date(0).toISOString(),
    testDir: opts.testDir ?? "tests",
    files: [],
    suites: [],
    ok: true,
  };

  return {
    get generation() {
      return generation;
    },
    getSnapshot() {
      return snapshot;
    },
    async reload() {
      const relativeTestDir = opts.testDir ?? "tests";
      const absTestDir = join(cwd, relativeTestDir);
      const files = discoverTests(absTestDir);
      generation += 1;
      try {
        const registered = await loadTestFiles(files);
        snapshot = {
          generation,
          reloadedAt: new Date().toISOString(),
          testDir: relativeTestDir,
          files,
          suites: toEntries(registered),
          ok: true,
        };
      } catch (e) {
        snapshot = {
          generation,
          reloadedAt: new Date().toISOString(),
          testDir: relativeTestDir,
          files,
          suites: snapshot.suites,
          ok: false,
          error: e instanceof Error ? e.message : String(e),
        };
      }
      return snapshot;
    },
  };
}

/** Fingerprint of discovered suite files for change comparison in tests. */
export function suiteFilesFingerprint(files: string[]): string {
  return [...files].sort().join("\n");
}
